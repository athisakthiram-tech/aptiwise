-- Run only after the pending Cashfree migration is installed in an isolated
-- test database. The transaction rolls back every test event.
begin;

do $$
declare
  first_claim record;
  duplicate_claim record;
  reclaim record;
  second_reclaim record;
  completed boolean;
begin
  select * into first_claim from public.claim_cashfree_webhook_event(
    'test-event-first', 'SUBSCRIPTION_PAYMENT_SUCCESS', 'test-subscription',
    'test-payload-hash', now(), 30
  );
  if not first_claim.claimed then raise exception 'first claim must succeed'; end if;

  select * into duplicate_claim from public.claim_cashfree_webhook_event(
    'test-event-first', 'SUBSCRIPTION_PAYMENT_SUCCESS', 'test-subscription',
    'test-payload-hash', now(), 30
  );
  if duplicate_claim.claimed then raise exception 'unexpired duplicate claim must fail'; end if;

  select public.complete_cashfree_webhook_event(
    'test-event-first', first_claim.current_claim_token
  ) into completed;
  if not completed then raise exception 'claim completion must succeed'; end if;

  select * into duplicate_claim from public.claim_cashfree_webhook_event(
    'test-event-first', 'SUBSCRIPTION_PAYMENT_SUCCESS', 'test-subscription',
    'test-payload-hash', now(), 30
  );
  if duplicate_claim.claimed or duplicate_claim.current_status <> 'PROCESSED' then
    raise exception 'processed event must remain idempotent';
  end if;

  select * into first_claim from public.claim_cashfree_webhook_event(
    'test-event-reclaim', 'SUBSCRIPTION_PAYMENT_SUCCESS', 'test-subscription',
    'test-payload-hash-2', now(), 30
  );
  update public.payment_webhook_events
  set lease_expires_at = clock_timestamp() - interval '1 second'
  where provider = 'CASHFREE' and event_key = 'test-event-reclaim';

  select * into reclaim from public.claim_cashfree_webhook_event(
    'test-event-reclaim', 'SUBSCRIPTION_PAYMENT_SUCCESS', 'test-subscription',
    'test-payload-hash-2', now(), 30
  );
  if not reclaim.claimed or reclaim.current_attempt_count <> 2 then
    raise exception 'expired event must be reclaimed exactly once';
  end if;

  select * into second_reclaim from public.claim_cashfree_webhook_event(
    'test-event-reclaim', 'SUBSCRIPTION_PAYMENT_SUCCESS', 'test-subscription',
    'test-payload-hash-2', now(), 30
  );
  if second_reclaim.claimed then raise exception 'second reclaim must fail'; end if;

  if public.complete_cashfree_webhook_event(
    'test-event-reclaim', first_claim.current_claim_token
  ) then raise exception 'stale fencing token must not complete reclaimed work'; end if;
end;
$$;

rollback;
