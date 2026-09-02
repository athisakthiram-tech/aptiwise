-- Provider checkout bindings and webhook replay ledger only. This migration
-- does not alter existing leads, quota counters, or quota trigger behavior.
create table public.payment_subscription_attempts (
  id uuid primary key default gen_random_uuid(),
  advisor_id uuid not null references auth.users(id) on delete cascade,
  provider text not null check (provider = 'CASHFREE'),
  environment text not null check (environment in ('SANDBOX', 'PRODUCTION')),
  logical_plan text not null check (logical_plan in ('MONTHLY', 'YEARLY')),
  provider_plan_id text not null,
  provider_subscription_id text not null unique,
  provider_status text,
  status text not null default 'CREATED' check (
    status in ('CREATED', 'AUTH_PENDING', 'AUTHORIZED', 'ACTIVE', 'PAST_DUE', 'CANCELLED', 'EXPIRED', 'FAILED')
  ),
  expected_amount numeric(12,2) not null check (expected_amount > 0),
  currency text not null check (currency = 'INR'),
  interval_type text not null check (interval_type in ('MONTH', 'YEAR')),
  intervals integer not null check (intervals = 1),
  last_event_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index payment_subscription_attempts_advisor_created_idx
  on public.payment_subscription_attempts(advisor_id, created_at desc);

create table public.payment_webhook_events (
  provider text not null check (provider = 'CASHFREE'),
  event_key text not null,
  event_type text not null,
  provider_subscription_id text,
  payload_hash text not null,
  provider_event_at timestamptz,
  processing_status text not null default 'PROCESSING' check (
    processing_status in ('PROCESSING', 'PROCESSED', 'FAILED', 'REJECTED')
  ),
  processing_started_at timestamptz not null default now(),
  lease_expires_at timestamptz not null,
  claim_token uuid not null default gen_random_uuid(),
  attempt_count integer not null default 1 check (attempt_count > 0),
  last_error_code text,
  processed_at timestamptz,
  created_at timestamptz not null default now(),
  primary key (provider, event_key)
);

comment on table public.payment_subscription_attempts is
  'Server-created provider subscription bindings. Advisors can read only their own rows and cannot write them.';
comment on table public.payment_webhook_events is
  'Trusted-server webhook replay ledger. Raw webhook payloads and payment credentials are never stored.';

create trigger payment_subscription_attempts_set_updated_at
  before update on public.payment_subscription_attempts
  for each row execute procedure public.set_updated_at();

alter table public.payment_subscription_attempts enable row level security;
alter table public.payment_subscription_attempts force row level security;
alter table public.payment_webhook_events enable row level security;
alter table public.payment_webhook_events force row level security;

revoke all on table public.payment_subscription_attempts, public.payment_webhook_events
  from public, anon, authenticated;
grant select on table public.payment_subscription_attempts to authenticated;
grant all on table public.payment_subscription_attempts, public.payment_webhook_events
  to service_role;

create policy "payment_subscription_attempts_select_own"
  on public.payment_subscription_attempts
  for select
  to authenticated
  using ((select auth.uid()) is not null and (select auth.uid()) = advisor_id);

create or replace function public.claim_cashfree_webhook_event(
  p_event_key text,
  p_event_type text,
  p_provider_subscription_id text,
  p_payload_hash text,
  p_provider_event_at timestamptz,
  p_lease_seconds integer default 120
)
returns table (
  claimed boolean,
  current_status text,
  current_claim_token uuid,
  payload_matches boolean,
  current_attempt_count integer
)
language plpgsql
security definer
set search_path = ''
as $$
declare
  claimed_row public.payment_webhook_events%rowtype;
  existing_row public.payment_webhook_events%rowtype;
  lease_duration interval := make_interval(secs => least(greatest(p_lease_seconds, 30), 600));
begin
  if p_event_key is null or length(p_event_key) = 0
    or p_event_type is null or length(p_event_type) = 0
    or p_payload_hash is null or length(p_payload_hash) = 0 then
    raise exception using errcode = '22023', message = 'Invalid webhook claim input';
  end if;

  insert into public.payment_webhook_events (
    provider,
    event_key,
    event_type,
    provider_subscription_id,
    payload_hash,
    provider_event_at,
    processing_status,
    processing_started_at,
    lease_expires_at,
    claim_token,
    attempt_count
  ) values (
    'CASHFREE',
    p_event_key,
    p_event_type,
    p_provider_subscription_id,
    p_payload_hash,
    p_provider_event_at,
    'PROCESSING',
    clock_timestamp(),
    clock_timestamp() + lease_duration,
    gen_random_uuid(),
    1
  )
  on conflict (provider, event_key) do update
  set processing_status = 'PROCESSING',
      processing_started_at = clock_timestamp(),
      lease_expires_at = clock_timestamp() + lease_duration,
      claim_token = gen_random_uuid(),
      attempt_count = public.payment_webhook_events.attempt_count + 1,
      last_error_code = null
  where public.payment_webhook_events.processing_status in ('PROCESSING', 'FAILED')
    and public.payment_webhook_events.lease_expires_at <= clock_timestamp()
    and public.payment_webhook_events.payload_hash = excluded.payload_hash
    and public.payment_webhook_events.event_type = excluded.event_type
    and public.payment_webhook_events.provider_subscription_id is not distinct from excluded.provider_subscription_id
  returning * into claimed_row;

  if found then
    return query select
      true,
      claimed_row.processing_status,
      claimed_row.claim_token,
      true,
      claimed_row.attempt_count;
    return;
  end if;

  select * into strict existing_row
  from public.payment_webhook_events
  where provider = 'CASHFREE' and event_key = p_event_key;

  return query select
    false,
    existing_row.processing_status,
    null::uuid,
    existing_row.payload_hash = p_payload_hash
      and existing_row.event_type = p_event_type
      and existing_row.provider_subscription_id is not distinct from p_provider_subscription_id,
    existing_row.attempt_count;
end;
$$;

create or replace function public.complete_cashfree_webhook_event(
  p_event_key text,
  p_claim_token uuid
)
returns boolean
language sql
security definer
set search_path = ''
as $$
  with completed as (
    update public.payment_webhook_events
    set processing_status = 'PROCESSED',
        processed_at = clock_timestamp(),
        lease_expires_at = clock_timestamp(),
        claim_token = gen_random_uuid(),
        last_error_code = null
    where provider = 'CASHFREE'
      and event_key = p_event_key
      and processing_status = 'PROCESSING'
      and claim_token = p_claim_token
    returning 1
  )
  select exists (select 1 from completed);
$$;

create or replace function public.fail_cashfree_webhook_event(
  p_event_key text,
  p_claim_token uuid,
  p_error_code text,
  p_retry_after_seconds integer default 30
)
returns boolean
language sql
security definer
set search_path = ''
as $$
  with failed as (
    update public.payment_webhook_events
    set processing_status = 'FAILED',
        lease_expires_at = clock_timestamp()
          + make_interval(secs => least(greatest(p_retry_after_seconds, 5), 300)),
        last_error_code = left(coalesce(p_error_code, 'PROCESSING_FAILED'), 80)
    where provider = 'CASHFREE'
      and event_key = p_event_key
      and processing_status = 'PROCESSING'
      and claim_token = p_claim_token
    returning 1
  )
  select exists (select 1 from failed);
$$;

create or replace function public.reject_cashfree_webhook_event(
  p_event_key text,
  p_claim_token uuid,
  p_error_code text
)
returns boolean
language sql
security definer
set search_path = ''
as $$
  with rejected as (
    update public.payment_webhook_events
    set processing_status = 'REJECTED',
        processed_at = clock_timestamp(),
        lease_expires_at = clock_timestamp(),
        claim_token = gen_random_uuid(),
        last_error_code = left(coalesce(p_error_code, 'INVALID_EVENT'), 80)
    where provider = 'CASHFREE'
      and event_key = p_event_key
      and processing_status = 'PROCESSING'
      and claim_token = p_claim_token
    returning 1
  )
  select exists (select 1 from rejected);
$$;

revoke all on function public.claim_cashfree_webhook_event(text, text, text, text, timestamptz, integer)
  from public, anon, authenticated;
revoke all on function public.complete_cashfree_webhook_event(text, uuid)
  from public, anon, authenticated;
revoke all on function public.fail_cashfree_webhook_event(text, uuid, text, integer)
  from public, anon, authenticated;
revoke all on function public.reject_cashfree_webhook_event(text, uuid, text)
  from public, anon, authenticated;

grant execute on function public.claim_cashfree_webhook_event(text, text, text, text, timestamptz, integer)
  to service_role;
grant execute on function public.complete_cashfree_webhook_event(text, uuid)
  to service_role;
grant execute on function public.fail_cashfree_webhook_event(text, uuid, text, integer)
  to service_role;
grant execute on function public.reject_cashfree_webhook_event(text, uuid, text)
  to service_role;
