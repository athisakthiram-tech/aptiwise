-- Additive Cashfree Payment Gateway order ledger and atomic entitlement application.
-- Existing CRM, quota, subscription-payment, and entitlement rows are preserved.
create table public.payment_order_attempts (
  id uuid primary key default gen_random_uuid(),
  advisor_id uuid not null references auth.users(id) on delete cascade,
  provider text not null check (provider = 'CASHFREE'),
  environment text not null check (environment in ('SANDBOX','PRODUCTION')),
  logical_plan text not null check (logical_plan in ('MONTHLY','YEARLY')),
  merchant_order_id text not null,
  provider_order_id text,
  provider_status text,
  status text not null default 'CREATED' check (status in ('CREATED','PAYMENT_PENDING','PAID','FAILED','CANCELLED','EXPIRED')),
  expected_amount numeric(12,2) not null,
  currency text not null check (currency = 'INR'),
  last_event_at timestamptz,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
  unique(provider, environment, merchant_order_id),
  check ((logical_plan='MONTHLY' and expected_amount=49) or (logical_plan='YEARLY' and expected_amount=499))
);
create index payment_order_attempts_advisor_created_idx on public.payment_order_attempts(advisor_id,created_at desc);

create table public.payment_gateway_applications (
  id uuid primary key default gen_random_uuid(), provider text not null check(provider='CASHFREE'),
  environment text not null check(environment in ('SANDBOX','PRODUCTION')),
  event_key text not null, attempt_id uuid not null references public.payment_order_attempts(id),
  advisor_id uuid not null references auth.users(id), merchant_order_id text not null,
  provider_payment_id text not null, payment_status text not null,
  payment_amount numeric(12,2) not null, payment_currency text not null,
  payment_time timestamptz not null, period_start timestamptz, period_end timestamptz,
  entitlement_applied boolean not null default false, created_at timestamptz not null default now(),
  unique(provider,environment,provider_payment_id), unique(provider,event_key)
);

create trigger payment_order_attempts_set_updated_at before update on public.payment_order_attempts
for each row execute procedure public.set_updated_at();
alter table public.payment_order_attempts enable row level security;
alter table public.payment_order_attempts force row level security;
alter table public.payment_gateway_applications enable row level security;
alter table public.payment_gateway_applications force row level security;
revoke all on public.payment_order_attempts, public.payment_gateway_applications from public,anon,authenticated;
grant select on public.payment_order_attempts to authenticated;
grant all on public.payment_order_attempts, public.payment_gateway_applications to service_role;
create policy "payment_order_attempts_select_own" on public.payment_order_attempts for select to authenticated
using ((select auth.uid()) is not null and (select auth.uid())=advisor_id);

create or replace function public.apply_cashfree_pg_payment(
  p_event_key text, p_claim_token uuid, p_attempt_id uuid, p_merchant_order_id text,
  p_provider_payment_id text, p_provider_event_at timestamptz, p_payment_status text,
  p_payment_amount numeric, p_payment_currency text, p_payment_time timestamptz
) returns table(outcome text, entitlement_applied boolean)
language plpgsql security definer set search_path=''
as $$
declare
  v_event public.payment_webhook_events%rowtype;
  v_attempt public.payment_order_attempts%rowtype;
  v_base timestamptz; v_end timestamptz; v_apply boolean := false;
begin
  select * into strict v_attempt from public.payment_order_attempts where id=p_attempt_id;
  perform pg_advisory_xact_lock(hashtextextended('CASHFREE:ADVISOR:'||v_attempt.advisor_id::text,721348));
  perform pg_advisory_xact_lock(hashtextextended('CASHFREE:PG:'||v_attempt.environment||':'||p_provider_payment_id,721348));
  select * into strict v_event from public.payment_webhook_events
    where provider='CASHFREE' and event_key=p_event_key for update;
  select * into strict v_attempt from public.payment_order_attempts where id=p_attempt_id for update;
  if v_event.processing_status<>'PROCESSING' or v_event.claim_token<>p_claim_token
    or v_event.provider_subscription_id is distinct from p_merchant_order_id
    or v_attempt.merchant_order_id<>p_merchant_order_id then
    raise exception using errcode='40001',message='Webhook claim lost or binding mismatch';
  end if;
  if p_payment_amount<>v_attempt.expected_amount or p_payment_currency<>v_attempt.currency
    or p_payment_status not in ('SUCCESS','FAILED','USER_DROPPED') then
    raise exception using errcode='22023',message='Invalid payment details';
  end if;
  if (p_payment_status='SUCCESS' and v_event.event_type<>'PAYMENT_SUCCESS_WEBHOOK')
    or (p_payment_status='FAILED' and v_event.event_type<>'PAYMENT_FAILED_WEBHOOK')
    or (p_payment_status='USER_DROPPED' and v_event.event_type<>'PAYMENT_USER_DROPPED_WEBHOOK') then
    raise exception using errcode='22023',message='Webhook type and payment status mismatch';
  end if;
  if exists(select 1 from public.payment_gateway_applications where provider='CASHFREE'
      and environment=v_attempt.environment and provider_payment_id=p_provider_payment_id) then
    update public.payment_webhook_events set processing_status='PROCESSED',processed_at=clock_timestamp(),
      lease_expires_at=clock_timestamp(),claim_token=gen_random_uuid(),last_error_code=null
      where provider='CASHFREE' and event_key=p_event_key and claim_token=p_claim_token;
    return query select 'DUPLICATE_PAYMENT'::text,false; return;
  end if;
  if p_payment_status='SUCCESS' then
    select greatest(p_payment_time,coalesce(current_period_end,p_payment_time)) into v_base
      from public.subscriptions where advisor_id=v_attempt.advisor_id and status='ACTIVE';
    v_base:=coalesce(v_base,p_payment_time);
    v_end:=case when v_attempt.logical_plan='MONTHLY'
      then ((v_base at time zone 'Asia/Kolkata')+interval '1 month') at time zone 'Asia/Kolkata'
      else ((v_base at time zone 'Asia/Kolkata')+interval '1 year') at time zone 'Asia/Kolkata' end;
    insert into public.subscriptions(advisor_id,plan,status,current_period_end,provider,provider_subscription_id)
      values(v_attempt.advisor_id,v_attempt.logical_plan,'ACTIVE',v_end,'CASHFREE',p_merchant_order_id)
      on conflict(advisor_id) do update set plan=excluded.plan,status='ACTIVE',current_period_end=excluded.current_period_end,
        provider='CASHFREE',provider_subscription_id=excluded.provider_subscription_id,updated_at=clock_timestamp();
    v_apply:=true;
  end if;
  insert into public.payment_gateway_applications(provider,environment,event_key,attempt_id,advisor_id,
    merchant_order_id,provider_payment_id,payment_status,payment_amount,payment_currency,payment_time,
    period_start,period_end,entitlement_applied)
  values('CASHFREE',v_attempt.environment,p_event_key,v_attempt.id,v_attempt.advisor_id,p_merchant_order_id,
    p_provider_payment_id,p_payment_status,p_payment_amount,p_payment_currency,p_payment_time,
    case when v_apply then v_base end,case when v_apply then v_end end,v_apply);
  update public.payment_order_attempts set status=case
      when v_apply or exists(select 1 from public.payment_gateway_applications
        where attempt_id=v_attempt.id and entitlement_applied) then 'PAID'
      when p_payment_status='USER_DROPPED' then 'CANCELLED' else 'FAILED' end,
    provider_status=p_payment_status,last_event_at=p_provider_event_at where id=v_attempt.id;
  update public.payment_webhook_events set processing_status='PROCESSED',processed_at=clock_timestamp(),
    lease_expires_at=clock_timestamp(),claim_token=gen_random_uuid(),last_error_code=null
    where provider='CASHFREE' and event_key=p_event_key and claim_token=p_claim_token;
  if not found then raise exception using errcode='40001',message='Webhook claim lost'; end if;
  return query select 'APPLIED'::text,v_apply;
end $$;
revoke all on function public.apply_cashfree_pg_payment(text,uuid,uuid,text,text,timestamptz,text,numeric,text,timestamptz)
from public,anon,authenticated;
grant execute on function public.apply_cashfree_pg_payment(text,uuid,uuid,text,text,timestamptz,text,numeric,text,timestamptz)
to service_role;

-- Active one-time access is time-bound. Existing leads are retained after expiry;
-- only new inserts above the permanent free cap are denied.
create or replace function public.enforce_lead_insert_quota()
returns trigger language plpgsql security definer set search_path=''
as $$
declare actor uuid:=auth.uid(); unlimited boolean; counter_updated uuid;
begin
  if actor is null then raise exception using errcode='42501',message='Authentication required'; end if;
  new.advisor_id:=actor;
  select exists(select 1 from public.subscriptions where advisor_id=actor and status='ACTIVE'
    and current_period_end is not null and current_period_end>clock_timestamp()) into unlimited;
  insert into public.lead_quota_counters(advisor_id,lead_count) values(actor,0) on conflict(advisor_id) do nothing;
  if unlimited then
    update public.lead_quota_counters set lead_count=lead_count+1,updated_at=now() where advisor_id=actor;
  else
    update public.lead_quota_counters set lead_count=lead_count+1,updated_at=now()
      where advisor_id=actor and lead_count<10 returning advisor_id into counter_updated;
    if counter_updated is null then raise exception using errcode='P0001',message='APTIWISE_FREE_LEAD_LIMIT',
      detail='Free plan supports up to 10 currently stored leads.'; end if;
  end if;
  return new;
end $$;
revoke all on function public.enforce_lead_insert_quota() from public,anon,authenticated;
