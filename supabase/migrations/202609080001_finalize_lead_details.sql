-- Local history for the manually approved lead schema. Do not rerun in production.
-- Occupation follows server validation (optional text, max 5000 characters).
-- Monthly income is optional INR, nonnegative, at most 12 integer/2 decimal digits.
-- Annual income is not converted into monthly income: those are different values.
-- One atomic block: incompatible existing data causes rollback, never silent deletion.
do $$
begin
  lock table public.leads in access exclusive mode;

  if exists (
    select 1 from information_schema.columns
    where table_schema = 'public' and table_name = 'leads'
      and column_name = 'annual_income'
  ) then
    -- Refuse to discard historical income in any environment where it is populated.
    if exists (select 1 from public.leads where annual_income is not null) then
      raise exception 'Cannot remove annual_income: preserve populated values before migration';
    end if;
  end if;

  alter table public.leads
    add column if not exists occupation text,
    add column if not exists monthly_income numeric(14,2);

  if not exists (
    select 1 from pg_constraint
    where conrelid = 'public.leads'::regclass
      and conname = 'leads_occupation_length_check'
  ) then
    alter table public.leads add constraint leads_occupation_length_check
      check (char_length(occupation) <= 5000);
  end if;

  if not exists (
    select 1 from pg_constraint
    where conrelid = 'public.leads'::regclass
      and conname = 'leads_monthly_income_value_check'
  ) then
    alter table public.leads add constraint leads_monthly_income_value_check
      check (
        monthly_income >= 0
        and monthly_income <= 999999999999.99
        and monthly_income <> 'NaN'::numeric
        and monthly_income = round(monthly_income, 2)
      );
  end if;

  alter table public.leads drop column if exists annual_income;
end;
$$;
