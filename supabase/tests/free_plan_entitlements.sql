-- Run against a disposable/local Supabase database after migrations.
-- The transaction is always rolled back and uses synthetic advisors only.
begin;

insert into auth.users (id, email, role, aud, created_at, updated_at)
values
  ('10000000-0000-4000-8000-000000000001', 'quota-a@example.invalid', 'authenticated', 'authenticated', now(), now()),
  ('10000000-0000-4000-8000-000000000002', 'quota-b@example.invalid', 'authenticated', 'authenticated', now(), now());

select set_config('request.jwt.claim.role', 'authenticated', true);
select set_config('request.jwt.claim.sub', '10000000-0000-4000-8000-000000000001', true);
set local role authenticated;

insert into public.leads (name, phone, stage, notes)
select 'TEST QUOTA A ' || n, '+9100000000' || lpad(n::text, 2, '0'), 'NEW_LEAD', 'quota test'
from generate_series(1, 10) as n;

do $$
begin
  begin
    insert into public.leads (name, phone, stage, notes)
    values ('TEST QUOTA A 11', '+910000000011', 'NEW_LEAD', 'must fail');
    raise exception 'Free advisor created lead 11';
  exception
    when sqlstate 'P0001' then
      if sqlerrm <> 'APTIWISE_FREE_LEAD_LIMIT' then raise; end if;
  end;

  begin
    insert into public.subscriptions (advisor_id, plan, status, provider)
    values (auth.uid(), 'MONTHLY', 'ACTIVE', 'TEST');
    raise exception 'Authenticated advisor inserted an ACTIVE subscription';
  exception when insufficient_privilege then null;
  end;
end;
$$;

reset role;

insert into public.subscriptions (advisor_id, plan, status, provider)
values ('10000000-0000-4000-8000-000000000001', 'MONTHLY', 'ACTIVE', 'TEST');

select set_config('request.jwt.claim.sub', '10000000-0000-4000-8000-000000000001', true);
set local role authenticated;
do $$
begin
  begin
    update public.subscriptions
    set status = 'ACTIVE'
    where advisor_id = auth.uid();
    raise exception 'Authenticated advisor updated subscription status';
  exception when insufficient_privilege then null;
  end;
end;
$$;
insert into public.leads (name, phone, stage, notes)
values
  ('TEST PAID A 11', '+910000000111', 'NEW_LEAD', 'paid quota test'),
  ('TEST PAID A 12', '+910000000112', 'NEW_LEAD', 'paid quota test');
reset role;

update public.subscriptions
set status = 'CANCELLED'
where advisor_id = '10000000-0000-4000-8000-000000000001';

select set_config('request.jwt.claim.sub', '10000000-0000-4000-8000-000000000001', true);
set local role authenticated;
do $$
begin
  begin
    insert into public.leads (name, phone, stage, notes)
    values ('TEST CANCELLED A', '+910000000113', 'NEW_LEAD', 'must fail');
    raise exception 'CANCELLED subscription bypassed the free quota';
  exception
    when sqlstate 'P0001' then
      if sqlerrm <> 'APTIWISE_FREE_LEAD_LIMIT' then raise; end if;
  end;
end;
$$;
reset role;

update public.subscriptions
set status = 'EXPIRED'
where advisor_id = '10000000-0000-4000-8000-000000000001';

select set_config('request.jwt.claim.sub', '10000000-0000-4000-8000-000000000001', true);
set local role authenticated;
do $$
begin
  begin
    insert into public.leads (name, phone, stage, notes)
    values ('TEST EXPIRED A', '+910000000114', 'NEW_LEAD', 'must fail');
    raise exception 'EXPIRED subscription bypassed the free quota';
  exception
    when sqlstate 'P0001' then
      if sqlerrm <> 'APTIWISE_FREE_LEAD_LIMIT' then raise; end if;
  end;
end;
$$;
reset role;

select set_config('request.jwt.claim.sub', '10000000-0000-4000-8000-000000000002', true);
set local role authenticated;
insert into public.leads (advisor_id, name, phone, stage, notes)
select
  '10000000-0000-4000-8000-000000000001',
  'TEST QUOTA B ' || n,
  '+9190000000' || lpad(n::text, 2, '0'),
  'NEW_LEAD',
  'spoofed advisor id must be replaced'
from generate_series(1, 10) as n;

do $$
declare
  visible_a integer;
  affected integer;
begin
  select count(*) into visible_a
  from public.leads
  where advisor_id = '10000000-0000-4000-8000-000000000001';
  if visible_a <> 0 then
    raise exception 'Advisor B could read Advisor A leads';
  end if;

  if exists (
    select 1 from public.subscriptions
    where advisor_id = '10000000-0000-4000-8000-000000000001'
  ) then
    raise exception 'Advisor B could read Advisor A entitlement';
  end if;

  update public.leads
  set name = 'CROSS ADVISOR WRITE MUST FAIL'
  where advisor_id = '10000000-0000-4000-8000-000000000001';
  get diagnostics affected = row_count;
  if affected <> 0 then
    raise exception 'Advisor B updated Advisor A leads';
  end if;

  if exists (
    select 1 from public.leads
    where advisor_id <> '10000000-0000-4000-8000-000000000002'
  ) then
    raise exception 'Browser-supplied advisor_id was trusted';
  end if;
end;
$$;

do $$
declare
  target_id uuid;
  affected integer;
begin
  select id into target_id
  from public.leads
  order by created_at
  limit 1;

  update public.leads
  set notes = 'TEST own CRUD update'
  where id = target_id;
  get diagnostics affected = row_count;
  if affected <> 1 then
    raise exception 'Advisor could not update own lead';
  end if;

  if not exists (
    select 1 from public.leads
    where id = target_id and notes = 'TEST own CRUD update'
  ) then
    raise exception 'Advisor could not retrieve updated own lead';
  end if;
end;
$$;

delete from public.leads
where id = (
  select id from public.leads order by created_at limit 1
);
insert into public.leads (name, phone, stage, notes)
values ('TEST REPLACEMENT B', '+919000000099', 'NEW_LEAD', 'delete freed a slot');

reset role;
rollback;
