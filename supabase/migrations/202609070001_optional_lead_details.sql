-- Additive, nullable fields: existing leads and advisor RLS remain unchanged.
alter table public.leads
  add column date_of_birth date,
  add column address text check (char_length(address) <= 5000),
  add column family_size integer check (family_size > 0),
  add column annual_income numeric(14,2) check (annual_income >= 0 and annual_income <> 'NaN'::numeric),
  add column previous_lic_policies text check (char_length(previous_lic_policies) <= 5000),
  add column other_policies text check (char_length(other_policies) <= 5000);
