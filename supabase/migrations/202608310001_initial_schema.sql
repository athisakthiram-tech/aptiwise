create extension if not exists pgcrypto;

create type public.lead_stage as enum (
  'NEW_LEAD',
  'CONTACTED',
  'CALL_LATER',
  'QUOTATION_GIVEN',
  'DECISION_PENDING',
  'CONVERTED',
  'NOT_INTERESTED'
);

create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  full_name text not null check (char_length(full_name) between 2 and 100),
  created_at timestamptz not null default now()
);

create table public.leads (
  id uuid primary key default gen_random_uuid(),
  advisor_id uuid not null references auth.users(id) on delete cascade default auth.uid(),
  name text not null check (char_length(name) between 2 and 120),
  phone text not null check (char_length(phone) between 7 and 24),
  stage public.lead_stage not null default 'NEW_LEAD',
  next_follow_up timestamptz,
  notes text not null default '' check (char_length(notes) <= 5000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.activities (
  id uuid primary key default gen_random_uuid(),
  lead_id uuid not null references public.leads(id) on delete cascade,
  advisor_id uuid not null references auth.users(id) on delete cascade default auth.uid(),
  activity_type text not null check (char_length(activity_type) between 2 and 60),
  note text not null default '' check (char_length(note) <= 5000),
  created_at timestamptz not null default now()
);

create index leads_advisor_id_idx on public.leads(advisor_id);
create index leads_advisor_follow_up_idx on public.leads(advisor_id, next_follow_up);
create index leads_advisor_stage_idx on public.leads(advisor_id, stage);
create index activities_advisor_id_idx on public.activities(advisor_id);
create index activities_lead_id_idx on public.activities(lead_id);

create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer set search_path = ''
as $$
begin
  insert into public.profiles (id, full_name)
  values (
    new.id,
    coalesce(nullif(trim(new.raw_user_meta_data ->> 'full_name'), ''), split_part(new.email, '@', 1))
  );
  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute procedure public.handle_new_user();

create or replace function public.set_row_advisor()
returns trigger
language plpgsql
security invoker set search_path = ''
as $$
begin
  if auth.uid() is null then
    raise exception 'Authentication required';
  end if;
  new.advisor_id := auth.uid();
  return new;
end;
$$;

create trigger leads_force_advisor
  before insert or update on public.leads
  for each row execute procedure public.set_row_advisor();

create trigger activities_force_advisor
  before insert or update on public.activities
  for each row execute procedure public.set_row_advisor();

create or replace function public.set_updated_at()
returns trigger
language plpgsql
security invoker set search_path = ''
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

create trigger leads_set_updated_at
  before update on public.leads
  for each row execute procedure public.set_updated_at();

alter table public.profiles enable row level security;
alter table public.leads enable row level security;
alter table public.activities enable row level security;

revoke all on table public.profiles, public.leads, public.activities from anon, authenticated;
grant select, update on table public.profiles to authenticated;
grant select, insert, update, delete on table public.leads to authenticated;
grant select, insert, update, delete on table public.activities to authenticated;

create policy "profiles_select_own" on public.profiles for select to authenticated
  using ((select auth.uid()) is not null and (select auth.uid()) = id);
create policy "profiles_update_own" on public.profiles for update to authenticated
  using ((select auth.uid()) is not null and (select auth.uid()) = id)
  with check ((select auth.uid()) = id);

create policy "leads_select_own" on public.leads for select to authenticated
  using ((select auth.uid()) is not null and (select auth.uid()) = advisor_id);
create policy "leads_insert_own" on public.leads for insert to authenticated
  with check ((select auth.uid()) is not null and (select auth.uid()) = advisor_id);
create policy "leads_update_own" on public.leads for update to authenticated
  using ((select auth.uid()) is not null and (select auth.uid()) = advisor_id)
  with check ((select auth.uid()) = advisor_id);
create policy "leads_delete_own" on public.leads for delete to authenticated
  using ((select auth.uid()) is not null and (select auth.uid()) = advisor_id);

create policy "activities_select_own" on public.activities for select to authenticated
  using ((select auth.uid()) is not null and (select auth.uid()) = advisor_id);
create policy "activities_insert_own" on public.activities for insert to authenticated
  with check (
    (select auth.uid()) is not null
    and (select auth.uid()) = advisor_id
    and exists (
      select 1 from public.leads
      where leads.id = lead_id and leads.advisor_id = (select auth.uid())
    )
  );
create policy "activities_update_own" on public.activities for update to authenticated
  using ((select auth.uid()) is not null and (select auth.uid()) = advisor_id)
  with check (
    (select auth.uid()) = advisor_id
    and exists (
      select 1 from public.leads
      where leads.id = lead_id and leads.advisor_id = (select auth.uid())
    )
  );
create policy "activities_delete_own" on public.activities for delete to authenticated
  using ((select auth.uid()) is not null and (select auth.uid()) = advisor_id);
