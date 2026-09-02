create type public.subscription_status as enum (
  'FREE',
  'ACTIVE',
  'PAST_DUE',
  'CANCELLED',
  'EXPIRED'
);

create table public.subscriptions (
  advisor_id uuid primary key references auth.users(id) on delete cascade,
  plan text not null default 'FREE' check (plan in ('FREE', 'MONTHLY', 'YEARLY')),
  status public.subscription_status not null default 'FREE',
  current_period_end timestamptz,
  provider text not null default 'NONE' check (char_length(provider) between 2 and 40),
  provider_subscription_id text unique,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (
    (status = 'FREE' and plan = 'FREE')
    or (status <> 'FREE' and plan <> 'FREE')
  )
);

comment on table public.subscriptions is
  'Payment entitlement state. Authenticated advisors may read only their own row; only trusted server roles may write.';

create table public.lead_quota_counters (
  advisor_id uuid primary key references auth.users(id) on delete cascade,
  lead_count integer not null default 0 check (lead_count >= 0),
  updated_at timestamptz not null default now()
);

comment on table public.lead_quota_counters is
  'Internal transactional counter used to enforce lead quotas without count-then-insert races.';

insert into public.lead_quota_counters (advisor_id, lead_count)
select advisor_id, count(*)::integer
from public.leads
group by advisor_id
on conflict (advisor_id) do update
set lead_count = excluded.lead_count,
    updated_at = now();

create index subscriptions_status_period_idx
  on public.subscriptions(status, current_period_end);

create or replace function public.enforce_lead_insert_quota()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  actor uuid := auth.uid();
  unlimited boolean;
  counter_updated uuid;
begin
  if actor is null then
    raise exception using
      errcode = '42501',
      message = 'Authentication required';
  end if;

  -- Never accept an advisor identity from the insert payload.
  new.advisor_id := actor;

  select exists (
    select 1
    from public.subscriptions
    where advisor_id = actor
      and status = 'ACTIVE'
  ) into unlimited;

  insert into public.lead_quota_counters (advisor_id, lead_count)
  values (actor, 0)
  on conflict (advisor_id) do nothing;

  if unlimited then
    update public.lead_quota_counters
    set lead_count = lead_count + 1,
        updated_at = now()
    where advisor_id = actor;
  else
    -- The row update is the serialization point. Under concurrent inserts only
    -- ten transactions can satisfy lead_count < 10.
    update public.lead_quota_counters
    set lead_count = lead_count + 1,
        updated_at = now()
    where advisor_id = actor
      and lead_count < 10
    returning advisor_id into counter_updated;

    if counter_updated is null then
      raise exception using
        errcode = 'P0001',
        message = 'APTIWISE_FREE_LEAD_LIMIT',
        detail = 'Free plan supports up to 10 currently stored leads.';
    end if;
  end if;

  return new;
end;
$$;

create or replace function public.decrement_lead_quota_counter()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.lead_quota_counters
  set lead_count = greatest(lead_count - 1, 0),
      updated_at = now()
  where advisor_id = old.advisor_id;
  return old;
end;
$$;

create trigger leads_enforce_free_plan_quota
  before insert on public.leads
  for each row execute procedure public.enforce_lead_insert_quota();

create trigger leads_release_quota_slot
  after delete on public.leads
  for each row execute procedure public.decrement_lead_quota_counter();

create trigger subscriptions_set_updated_at
  before update on public.subscriptions
  for each row execute procedure public.set_updated_at();

alter table public.subscriptions enable row level security;
alter table public.subscriptions force row level security;
alter table public.lead_quota_counters enable row level security;
alter table public.lead_quota_counters force row level security;

revoke all on table public.subscriptions, public.lead_quota_counters from anon, authenticated;
grant select on table public.subscriptions to authenticated;
grant all on table public.subscriptions, public.lead_quota_counters to service_role;

create policy "subscriptions_select_own"
  on public.subscriptions
  for select
  to authenticated
  using ((select auth.uid()) is not null and (select auth.uid()) = advisor_id);

revoke all on function public.enforce_lead_insert_quota() from public, anon, authenticated;
revoke all on function public.decrement_lead_quota_counter() from public, anon, authenticated;
