-- Atomically applies an already cryptographically verified Cashfree decision.
-- Additive only: no existing rows are rewritten or removed.
create table public.payment_webhook_applications (
  provider text not null check (provider = 'CASHFREE'),
  environment text not null check (environment in ('SANDBOX', 'PRODUCTION')),
  event_key text collate "C" not null,
  advisor_id uuid not null references auth.users(id) on delete cascade,
  attempt_id uuid not null references public.payment_subscription_attempts(id) on delete cascade,
  provider_subscription_id text not null,
  provider_payment_id text,
  provider_event_at timestamptz not null,
  event_rank smallint not null check (event_rank between 0 and 50),
  decision_kind text not null check (decision_kind in ('IGNORE', 'ENTITLEMENT')),
  entitlement_status public.subscription_status,
  payment_amount numeric(12,2),
  payment_currency text,
  billing_start timestamptz,
  billing_end timestamptz,
  attempt_applied boolean not null default false,
  entitlement_applied boolean not null default false,
  applied_at timestamptz not null default clock_timestamp(),
  primary key (provider, event_key),
  foreign key (provider, event_key)
    references public.payment_webhook_events(provider, event_key) on delete restrict,
  check ((decision_kind = 'ENTITLEMENT') = (entitlement_status is not null)),
  check (provider_payment_id is null or length(provider_payment_id) between 1 and 200)
);

create unique index payment_webhook_applications_payment_uidx
  on public.payment_webhook_applications(provider, environment, provider_payment_id, entitlement_status)
  where provider_payment_id is not null;
create index payment_webhook_applications_advisor_order_idx
  on public.payment_webhook_applications(advisor_id, provider_event_at desc, event_rank desc, event_key desc);
create index payment_webhook_applications_attempt_order_idx
  on public.payment_webhook_applications(attempt_id, provider_event_at desc, event_rank desc, event_key desc)
  where attempt_applied;

comment on table public.payment_webhook_applications is
  'Service-only immutable decision ledger; contains no raw payload, signature, secret, or payment instrument.';

alter table public.payment_webhook_applications enable row level security;
alter table public.payment_webhook_applications force row level security;
revoke all on table public.payment_webhook_applications from public, anon, authenticated;
grant all on table public.payment_webhook_applications to service_role;

create or replace function public.apply_cashfree_webhook_event(
  p_event_key text,
  p_claim_token uuid,
  p_attempt_id uuid,
  p_provider_subscription_id text,
  p_provider_payment_id text,
  p_provider_event_at timestamptz,
  p_event_rank integer,
  p_decision_kind text,
  p_attempt_status text,
  p_provider_status text,
  p_entitlement_plan text,
  p_entitlement_status public.subscription_status,
  p_period_end timestamptz,
  p_payment_type text,
  p_payment_status text,
  p_payment_amount numeric,
  p_payment_currency text,
  p_period_start timestamptz
)
returns table (outcome text, entitlement_applied boolean)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_event public.payment_webhook_events%rowtype;
  v_attempt public.payment_subscription_attempts%rowtype;
  v_existing_payment public.payment_webhook_applications%rowtype;
  v_previous_attempt public.payment_webhook_applications%rowtype;
  v_previous_entitlement public.payment_webhook_applications%rowtype;
  v_current_subscription public.subscriptions%rowtype;
  v_current_attempt public.payment_subscription_attempts%rowtype;
  v_entitlement_applied boolean := false;
  v_is_newer_attempt boolean := false;
  v_apply_attempt boolean := false;
  v_expected_rank integer;
  v_locked_advisor uuid;
  v_legacy_rank integer;
begin
  if p_event_key is null or p_claim_token is null or p_attempt_id is null
    or p_provider_subscription_id is null or p_provider_event_at is null
    or p_event_rank is null or p_event_rank not between 0 and 50
    or p_decision_kind is null or p_decision_kind not in ('IGNORE', 'ENTITLEMENT')
    or p_attempt_status is null or p_attempt_status not in ('CREATED','AUTH_PENDING','AUTHORIZED','ACTIVE','PAST_DUE','CANCELLED','EXPIRED','FAILED')
    or (p_provider_payment_id is not null and length(p_provider_payment_id) not between 1 and 200)
    or (p_decision_kind = 'ENTITLEMENT') <> (p_entitlement_status is not null) then
    raise exception using errcode = '22023', message = 'Invalid webhook application input';
  end if;

  select * into strict v_attempt from public.payment_subscription_attempts
  where id = p_attempt_id and provider = 'CASHFREE' and environment = 'SANDBOX'
    and provider_subscription_id = p_provider_subscription_id;

  -- Transaction-scoped, collision-safe serialization for one advisor.
  v_locked_advisor := v_attempt.advisor_id;
  perform pg_advisory_xact_lock(hashtextextended(v_locked_advisor::text, 721347));
  -- Serializes a payment ID even if a corrupt delivery binds it to another advisor.
  -- Fixed lock order: advisor, payment identity, event row, attempt row.
  if p_provider_payment_id is not null then
    perform pg_advisory_xact_lock(hashtextextended('CASHFREE:SANDBOX:' || p_provider_payment_id, 721348));
  end if;

  -- Re-read and lock after waiting for the advisor lock.
  select * into strict v_event from public.payment_webhook_events
  where provider = 'CASHFREE' and event_key = p_event_key for update;
  select * into strict v_attempt from public.payment_subscription_attempts
  where id = p_attempt_id and provider = 'CASHFREE' and environment = 'SANDBOX'
    and provider_subscription_id = p_provider_subscription_id for update;
  if v_attempt.advisor_id <> v_locked_advisor then
    raise exception using errcode = '40001', message = 'Binding changed while locking';
  end if;

  if v_event.processing_status <> 'PROCESSING'
    or v_event.claim_token <> p_claim_token
    or v_event.lease_expires_at <= clock_timestamp()
    or v_event.provider_subscription_id is distinct from p_provider_subscription_id
    or v_event.provider_event_at is distinct from p_provider_event_at then
    return query select 'STALE_CLAIM'::text, false;
    return;
  end if;

  -- Recheck the allowlist at the transaction boundary. The function accepts
  -- trusted-server inputs, never browser decisions; signature checks stay in HTTP.
  if v_attempt.currency <> 'INR' or v_attempt.intervals <> 1 or not (
    (v_attempt.provider_plan_id = 'aptiwise_monthly_49' and v_attempt.logical_plan = 'MONTHLY'
      and v_attempt.expected_amount = 49 and v_attempt.interval_type = 'MONTH') or
    (v_attempt.provider_plan_id = 'aptiwise_yearly_499' and v_attempt.logical_plan = 'YEARLY'
      and v_attempt.expected_amount = 499 and v_attempt.interval_type = 'YEAR')
  ) then
    raise exception using errcode = '22023', message = 'Invalid stored payment plan';
  end if;
  if p_decision_kind = 'ENTITLEMENT' then
    if p_entitlement_plan is distinct from v_attempt.logical_plan
      or p_attempt_status is distinct from p_entitlement_status::text then
      raise exception using errcode = '22023', message = 'Invalid entitlement decision';
    end if;
    if p_entitlement_status = 'ACTIVE' then
      if v_event.event_type <> 'SUBSCRIPTION_PAYMENT_SUCCESS'
        or p_payment_type is distinct from 'CHARGE' or p_payment_status is distinct from 'SUCCESS'
        or p_provider_payment_id is null or p_payment_amount is distinct from v_attempt.expected_amount
        or p_payment_currency is distinct from v_attempt.currency or p_period_start is null
        or p_period_end is distinct from ((
          (p_period_start at time zone 'Asia/Kolkata') +
          case when v_attempt.interval_type = 'MONTH' then interval '1 month' else interval '1 year' end
        ) at time zone 'Asia/Kolkata') then
        raise exception using errcode = '22023', message = 'Invalid successful charge';
      end if;
    elsif p_entitlement_status = 'PAST_DUE' then
      if v_event.event_type <> 'SUBSCRIPTION_PAYMENT_FAILED' or p_payment_type is distinct from 'CHARGE'
        or p_payment_status is distinct from 'FAILED' then
        raise exception using errcode = '22023', message = 'Invalid failed charge';
      end if;
    elsif p_entitlement_status = 'CANCELLED' then
      if ((v_event.event_type = 'SUBSCRIPTION_PAYMENT_CANCELLED' and p_payment_type = 'CHARGE'
          and p_payment_status = 'CANCELLED') or
        (v_event.event_type = 'SUBSCRIPTION_STATUS_CHANGED' and p_provider_status in ('CANCELLED','CUSTOMER_CANCELLED'))) is not true then
        raise exception using errcode = '22023', message = 'Invalid cancellation';
      end if;
    elsif p_entitlement_status = 'EXPIRED' then
      if v_event.event_type <> 'SUBSCRIPTION_STATUS_CHANGED'
        or p_provider_status is null or p_provider_status not in ('EXPIRED','COMPLETED') then
        raise exception using errcode = '22023', message = 'Invalid expiry';
      end if;
    else
      raise exception using errcode = '22023', message = 'Unsupported entitlement status';
    end if;
  elsif p_attempt_status in ('ACTIVE','PAST_DUE','CANCELLED','EXPIRED') then
    raise exception using errcode = '22023', message = 'Invalid authorization checkout state';
  end if;
  if p_entitlement_status is distinct from 'ACTIVE' and
    (p_period_start is not null or p_period_end is not null) then
    raise exception using errcode = '22023', message = 'Unexpected charge receipt';
  end if;
  if p_decision_kind = 'ENTITLEMENT' and p_payment_type = 'CHARGE' then
    if p_provider_payment_id is null or p_payment_amount is distinct from v_attempt.expected_amount
      or p_payment_currency is distinct from v_attempt.currency then
      raise exception using errcode = '22023', message = 'Invalid charge identity';
    end if;
  elsif p_provider_payment_id is not null then
    raise exception using errcode = '22023', message = 'Unexpected charge identity';
  end if;
  v_expected_rank := case
    when p_entitlement_status in ('CANCELLED','EXPIRED') and v_event.event_type = 'SUBSCRIPTION_STATUS_CHANGED' then 50
    when p_entitlement_status = 'ACTIVE' then 40
    when p_entitlement_status in ('PAST_DUE','CANCELLED') then 30
    when p_attempt_status = 'AUTHORIZED' then 20
    when p_attempt_status = 'FAILED' then 15
    else 10 end;
  if p_event_rank <> v_expected_rank then
    raise exception using errcode = '22023', message = 'Invalid event rank';
  end if;

  if p_provider_payment_id is not null then
    if exists (select 1 from public.payment_webhook_applications
      where provider = 'CASHFREE' and environment = 'SANDBOX'
        and provider_payment_id = p_provider_payment_id
        and (advisor_id <> v_attempt.advisor_id or attempt_id <> v_attempt.id
          or provider_subscription_id <> p_provider_subscription_id)) then
      raise exception using errcode = '23505', message = 'Provider payment binding conflict';
    end if;
    select * into v_existing_payment from public.payment_webhook_applications
    where provider = 'CASHFREE' and environment = 'SANDBOX'
      and provider_payment_id = p_provider_payment_id
      and entitlement_status in ('ACTIVE', p_entitlement_status)
    order by (entitlement_status = 'ACTIVE') desc limit 1;
    if found then
      if v_existing_payment.advisor_id <> v_attempt.advisor_id
        or v_existing_payment.attempt_id <> v_attempt.id
        or v_existing_payment.provider_subscription_id <> p_provider_subscription_id
        or v_existing_payment.payment_amount is distinct from p_payment_amount
        or v_existing_payment.payment_currency is distinct from p_payment_currency
        or (p_entitlement_status = 'ACTIVE' and (
          v_existing_payment.billing_start is distinct from p_period_start
          or v_existing_payment.billing_end is distinct from p_period_end)) then
        raise exception using errcode = '23505', message = 'Provider payment binding conflict';
      end if;
      if v_event.lease_expires_at <= clock_timestamp() then
        raise exception using errcode = '40001', message = 'Webhook lease expired during application';
      end if;
      update public.payment_webhook_events set processing_status = 'PROCESSED',
        processed_at = clock_timestamp(), lease_expires_at = clock_timestamp(),
        claim_token = gen_random_uuid(), last_error_code = null
      where provider = 'CASHFREE' and event_key = p_event_key and claim_token = p_claim_token;
      return query select 'DUPLICATE_PAYMENT'::text, false;
      return;
    end if;
  end if;

  select * into v_previous_attempt from public.payment_webhook_applications
  where attempt_id = v_attempt.id and attempt_applied
  order by provider_event_at desc, event_rank desc, event_key desc limit 1;

  v_legacy_rank := case when v_attempt.status in ('CANCELLED','EXPIRED') then 50
    when v_attempt.status = 'ACTIVE' then 40 when v_attempt.status = 'PAST_DUE' then 30
    when v_attempt.status = 'AUTHORIZED' then 20 when v_attempt.status = 'FAILED' then 15 else 10 end;

  v_apply_attempt := case when found then
    (p_provider_event_at,p_event_rank,p_event_key collate "C") >
    (v_previous_attempt.provider_event_at,v_previous_attempt.event_rank,v_previous_attempt.event_key collate "C")
    else v_attempt.last_event_at is null or
      (p_provider_event_at,p_event_rank) > (v_attempt.last_event_at,v_legacy_rank) end;

  insert into public.payment_webhook_applications(provider,environment,event_key,advisor_id,
    attempt_id,provider_subscription_id,provider_payment_id,provider_event_at,event_rank,
    decision_kind,entitlement_status,payment_amount,payment_currency,billing_start,billing_end)
  values ('CASHFREE','SANDBOX',p_event_key,v_attempt.advisor_id,v_attempt.id,
    p_provider_subscription_id,p_provider_payment_id,p_provider_event_at,p_event_rank,
    p_decision_kind,p_entitlement_status,p_payment_amount,p_payment_currency,p_period_start,p_period_end);

  -- Never let an authorization observation downgrade paid checkout state.
  update public.payment_subscription_attempts set
    status = case when status = 'ACTIVE' and p_decision_kind = 'IGNORE' then status else p_attempt_status end,
    provider_status = coalesce(p_provider_status, provider_status), last_event_at = p_provider_event_at
  where id = v_attempt.id and v_apply_attempt;

  if p_decision_kind = 'ENTITLEMENT' then
    select * into v_previous_entitlement from public.payment_webhook_applications
    where advisor_id = v_attempt.advisor_id and payment_webhook_applications.entitlement_applied
      and event_key <> p_event_key
    order by provider_event_at desc, event_rank desc, event_key desc limit 1;

    select * into v_current_subscription from public.subscriptions
    where advisor_id = v_attempt.advisor_id for update;
    if found and v_current_subscription.provider_subscription_id is not null
       and v_current_subscription.provider_subscription_id <> p_provider_subscription_id then
      select * into v_current_attempt from public.payment_subscription_attempts
      where provider_subscription_id = v_current_subscription.provider_subscription_id;
      v_is_newer_attempt := not found or v_attempt.created_at > v_current_attempt.created_at;
    else
      v_is_newer_attempt := true;
    end if;

    if (v_previous_entitlement.event_key is null or
        (p_provider_event_at,p_event_rank,p_event_key collate "C") >
        (v_previous_entitlement.provider_event_at,v_previous_entitlement.event_rank,v_previous_entitlement.event_key collate "C"))
       and (v_current_subscription.advisor_id is null
            or v_current_subscription.provider_subscription_id = p_provider_subscription_id
            or (p_entitlement_status = 'ACTIVE' and v_is_newer_attempt))
       and (v_previous_entitlement.event_key is not null or v_attempt.last_event_at is null
            or (p_provider_event_at,p_event_rank) > (v_attempt.last_event_at,v_legacy_rank)) then
      insert into public.subscriptions(advisor_id,plan,status,current_period_end,provider,
        provider_subscription_id,updated_at)
      values (v_attempt.advisor_id,p_entitlement_plan,p_entitlement_status,p_period_end,
        'CASHFREE',p_provider_subscription_id,clock_timestamp())
      on conflict (advisor_id) do update set plan = excluded.plan, status = excluded.status,
        current_period_end = case when excluded.status = 'ACTIVE'
          then greatest(public.subscriptions.current_period_end, excluded.current_period_end)
          else public.subscriptions.current_period_end end,
        provider = excluded.provider, provider_subscription_id = excluded.provider_subscription_id,
        updated_at = excluded.updated_at;
      v_entitlement_applied := true;
    end if;
  end if;

  update public.payment_webhook_applications set attempt_applied = v_apply_attempt,
    entitlement_applied = v_entitlement_applied
  where provider = 'CASHFREE' and event_key = p_event_key;

  -- Any lease expiry during the transaction rolls back every related write.
  if v_event.lease_expires_at <= clock_timestamp() then
    raise exception using errcode = '40001', message = 'Webhook lease expired during application';
  end if;

  update public.payment_webhook_events set processing_status = 'PROCESSED',
    processed_at = clock_timestamp(), lease_expires_at = clock_timestamp(),
    claim_token = gen_random_uuid(), last_error_code = null
  where provider = 'CASHFREE' and event_key = p_event_key and claim_token = p_claim_token;
  if not found then raise exception 'Webhook fence changed during application'; end if;
  return query select 'APPLIED'::text, v_entitlement_applied;
end;
$$;

revoke all on function public.apply_cashfree_webhook_event(text,uuid,uuid,text,text,
  timestamptz,integer,text,text,text,text,public.subscription_status,timestamptz,text,text,numeric,text,timestamptz)
  from public, anon, authenticated;
grant execute on function public.apply_cashfree_webhook_event(text,uuid,uuid,text,text,
  timestamptz,integer,text,text,text,text,public.subscription_status,timestamptz,text,text,numeric,text,timestamptz)
  to service_role;
