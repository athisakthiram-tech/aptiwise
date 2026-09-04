-- Qualify the payment application column that shares the RPC output name.
-- This replaces only the function body; no tables or existing rows are changed.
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
      when v_apply or exists(select 1 from public.payment_gateway_applications as pga
        where pga.attempt_id=v_attempt.id and pga.entitlement_applied) then 'PAID'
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
