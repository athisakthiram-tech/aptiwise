-- Read-only aggregate snapshot. Never returns customer or payment contents.
with counts as (
  select advisor_id,count(*)::bigint as n from public.leads group by advisor_id
), quota as (
  select count(*) as mismatches from counts c
  full join public.lead_quota_counters q on q.advisor_id=c.advisor_id
  where coalesce(c.n,0) <> coalesce(q.lead_count,0)
)
select
  (select count(*) from public.leads) as leads,
  (select count(*) from public.profiles) as profiles,
  (select count(*) from public.subscriptions) as subscriptions,
  (select count(*) from public.payment_subscription_attempts) as payment_attempts,
  (select count(*) from public.payment_webhook_events) as webhook_events,
  (select mismatches from quota) as quota_mismatches,
  (select count(*) from public.leads l left join auth.users u on u.id=l.advisor_id where u.id is null) as missing_lead_owners,
  (select md5(coalesce(string_agg(id::text||':'||advisor_id::text,',' order by id),'')) from public.leads) as lead_ownership_fingerprint,
  (select md5(coalesce(string_agg(md5(row_to_json(l)::text),'' order by id),'')) from public.leads l) as leads_fingerprint,
  (select md5(coalesce(string_agg(md5(row_to_json(p)::text),'' order by id),'')) from public.profiles p) as profiles_fingerprint,
  (select md5(coalesce(string_agg(md5(row_to_json(s)::text),'' order by advisor_id),'')) from public.subscriptions s) as subscriptions_fingerprint,
  (select md5(coalesce(string_agg(md5(row_to_json(a)::text),'' order by id),'')) from public.payment_subscription_attempts a) as attempts_fingerprint,
  (select md5(coalesce(string_agg(md5(row_to_json(e)::text),'' order by provider,event_key),'')) from public.payment_webhook_events e) as webhook_fingerprint,
  (select md5(coalesce(string_agg(md5(row_to_json(q)::text),'' order by advisor_id),'')) from public.lead_quota_counters q) as quota_fingerprint,
  (select md5(coalesce(string_agg(md5(row_to_json(a)::text),'' order by id),'')) from public.activities a) as activities_fingerprint;
