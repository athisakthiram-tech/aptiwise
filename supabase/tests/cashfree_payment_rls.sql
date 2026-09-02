-- Production-safe transactional RLS tests. Every synthetic identity and row is
-- rolled back. Run only with the linked database administration connection.
begin;

insert into auth.users (
  instance_id, id, aud, role, email, encrypted_password,
  email_confirmed_at, raw_user_meta_data, created_at, updated_at
) values
  ('00000000-0000-0000-0000-000000000000', 'f0000000-0000-4000-8000-000000000001',
   'authenticated', 'authenticated', 'cashfree-dbtest-a@invalid.example', '', now(),
   '{"full_name":"Cashfree Test A"}'::jsonb, now(), now()),
  ('00000000-0000-0000-0000-000000000000', 'f0000000-0000-4000-8000-000000000002',
   'authenticated', 'authenticated', 'cashfree-dbtest-b@invalid.example', '', now(),
   '{"full_name":"Cashfree Test B"}'::jsonb, now(), now());

insert into public.payment_subscription_attempts (
  advisor_id, provider, environment, logical_plan, provider_plan_id,
  provider_subscription_id, expected_amount, currency, interval_type, intervals
) values (
  'f0000000-0000-4000-8000-000000000001', 'CASHFREE', 'SANDBOX', 'MONTHLY',
  'aptiwise_monthly_49', 'test-rls-subscription-a', 49, 'INR', 'MONTH', 1
);

set local role authenticated;
select set_config(
  'request.jwt.claim.sub',
  'f0000000-0000-4000-8000-000000000002',
  true
);

do $$
declare
  visible_other_attempts integer;
begin
  select count(*) into visible_other_attempts
  from public.payment_subscription_attempts
  where advisor_id = 'f0000000-0000-4000-8000-000000000001';
  if visible_other_attempts <> 0 then
    raise exception 'advisor B can read advisor A checkout attempt';
  end if;

  begin
    insert into public.payment_subscription_attempts (
      advisor_id, provider, environment, logical_plan, provider_plan_id,
      provider_subscription_id, expected_amount, currency, interval_type, intervals
    ) values (
      'f0000000-0000-4000-8000-000000000002', 'CASHFREE', 'SANDBOX', 'MONTHLY',
      'aptiwise_monthly_49', 'test-forged-attempt', 49, 'INR', 'MONTH', 1
    );
    raise exception 'authenticated attempt insert unexpectedly succeeded';
  exception when insufficient_privilege then null;
  end;

  begin
    insert into public.payment_webhook_events (
      provider, event_key, event_type, provider_subscription_id, payload_hash,
      lease_expires_at
    ) values (
      'CASHFREE', 'test-forged-event', 'SUBSCRIPTION_PAYMENT_SUCCESS',
      'test-forged-attempt', 'test-hash', now() + interval '2 minutes'
    );
    raise exception 'authenticated webhook insert unexpectedly succeeded';
  exception when insufficient_privilege then null;
  end;

  begin
    insert into public.subscriptions (
      advisor_id, plan, status, provider, provider_subscription_id
    ) values (
      'f0000000-0000-4000-8000-000000000002', 'MONTHLY', 'ACTIVE',
      'CASHFREE', 'test-forged-active'
    );
    raise exception 'authenticated ACTIVE entitlement insert unexpectedly succeeded';
  exception when insufficient_privilege then null;
  end;
end;
$$;

reset role;

do $$
declare
  claimed_event record;
  reclaimed_event record;
begin
  select * into claimed_event from public.claim_cashfree_webhook_event(
    'test-retry-event', 'SUBSCRIPTION_PAYMENT_SUCCESS', 'test-retry-subscription',
    'test-retry-hash', now(), 30
  );
  if not public.fail_cashfree_webhook_event(
    'test-retry-event', claimed_event.current_claim_token,
    'SIMULATED_RETRYABLE_FAILURE', 5
  ) then raise exception 'retryable failure transition failed'; end if;

  update public.payment_webhook_events
  set lease_expires_at = clock_timestamp() - interval '1 second'
  where provider = 'CASHFREE' and event_key = 'test-retry-event';

  select * into reclaimed_event from public.claim_cashfree_webhook_event(
    'test-retry-event', 'SUBSCRIPTION_PAYMENT_SUCCESS', 'test-retry-subscription',
    'test-retry-hash', now(), 30
  );
  if not reclaimed_event.claimed or reclaimed_event.current_attempt_count <> 2 then
    raise exception 'failed event was not reclaimable';
  end if;

  select * into claimed_event from public.claim_cashfree_webhook_event(
    'test-rejected-event', 'SUBSCRIPTION_PAYMENT_SUCCESS', 'test-rejected-subscription',
    'test-rejected-hash', now(), 30
  );
  if not public.reject_cashfree_webhook_event(
    'test-rejected-event', claimed_event.current_claim_token, 'INVALID_PROVIDER_EVENT'
  ) then raise exception 'invalid event rejection failed'; end if;
  if exists (
    select 1 from public.subscriptions
    where provider_subscription_id = 'test-rejected-subscription'
  ) then raise exception 'rejected event activated entitlement'; end if;
  select * into reclaimed_event from public.claim_cashfree_webhook_event(
    'test-rejected-event', 'SUBSCRIPTION_PAYMENT_SUCCESS', 'test-rejected-subscription',
    'test-rejected-hash', now(), 30
  );
  if reclaimed_event.claimed or reclaimed_event.current_status <> 'REJECTED' then
    raise exception 'rejected event was reclaimable';
  end if;
end;
$$;

rollback;
