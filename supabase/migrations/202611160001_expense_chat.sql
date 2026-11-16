-- Expense tracker chatbot.
-- A "bill" is one thing the user saved (a typed line, a pasted bill, an SMS or a bill photo);
-- its "entries" are the items, each an expense or money received. "Messages" are the chat history.
-- Bill photos are never stored: only what was read from them.
-- Every row belongs to one user; only that user can read or change it.

create table public.expense_bills (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  merchant text check (merchant is null or char_length(merchant) <= 120),
  bill_date date not null,
  total numeric(12,2) check (total is null or (total >= 0 and total < 100000000)),
  source text not null check (source in ('text', 'photo', 'sms')),
  payment text check (payment in ('cash', 'upi', 'card', 'bank')),
  created_at timestamptz not null default now()
);

create table public.expense_entries (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  bill_id uuid not null references public.expense_bills(id) on delete cascade,
  kind text not null check (kind in ('expense', 'income')),
  item text not null check (char_length(item) between 1 and 120),
  amount numeric(12,2) not null check (amount > 0 and amount < 100000000),
  category text not null check (category in (
    'Food', 'Groceries', 'Transport', 'Bills', 'Rent', 'Shopping', 'Health', 'Education',
    'Entertainment', 'Home', 'Loan/EMI', 'Gifts', 'Other',
    'Salary', 'Refund', 'Gift received', 'Other income')),
  spent_on date not null,
  created_at timestamptz not null default now()
);

create table public.expense_messages (
  id bigint generated always as identity primary key,
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  role text not null check (role in ('user', 'bot')),
  body text not null check (char_length(body) between 1 and 4000),
  bill_id uuid references public.expense_bills(id) on delete set null,
  data jsonb check (data is null or pg_column_size(data) < 8192),
  created_at timestamptz not null default now()
);

create index expense_bills_user_created_idx on public.expense_bills (user_id, created_at desc);
create index expense_entries_user_date_idx on public.expense_entries (user_id, spent_on desc);
create index expense_entries_bill_idx on public.expense_entries (bill_id);
create index expense_messages_user_idx on public.expense_messages (user_id, id desc);

alter table public.expense_bills enable row level security;
alter table public.expense_entries enable row level security;
alter table public.expense_messages enable row level security;

revoke all on table public.expense_bills, public.expense_entries, public.expense_messages from anon, authenticated;
grant select, insert, delete on table public.expense_bills to authenticated;
grant select, insert, update, delete on table public.expense_entries to authenticated;
grant select, insert, delete on table public.expense_messages to authenticated;

create policy "expense_bills_select_own" on public.expense_bills for select to authenticated
  using ((select auth.uid()) is not null and (select auth.uid()) = user_id);
create policy "expense_bills_insert_own" on public.expense_bills for insert to authenticated
  with check ((select auth.uid()) is not null and (select auth.uid()) = user_id);
create policy "expense_bills_delete_own" on public.expense_bills for delete to authenticated
  using ((select auth.uid()) is not null and (select auth.uid()) = user_id);

-- Entries must belong to one of the user's own bills.
create policy "expense_entries_select_own" on public.expense_entries for select to authenticated
  using ((select auth.uid()) is not null and (select auth.uid()) = user_id);
create policy "expense_entries_insert_own" on public.expense_entries for insert to authenticated
  with check (
    (select auth.uid()) is not null
    and (select auth.uid()) = user_id
    and exists (select 1 from public.expense_bills b where b.id = bill_id and b.user_id = (select auth.uid()))
  );
create policy "expense_entries_update_own" on public.expense_entries for update to authenticated
  using ((select auth.uid()) is not null and (select auth.uid()) = user_id)
  with check (
    (select auth.uid()) = user_id
    and exists (select 1 from public.expense_bills b where b.id = bill_id and b.user_id = (select auth.uid()))
  );
create policy "expense_entries_delete_own" on public.expense_entries for delete to authenticated
  using ((select auth.uid()) is not null and (select auth.uid()) = user_id);

create policy "expense_messages_select_own" on public.expense_messages for select to authenticated
  using ((select auth.uid()) is not null and (select auth.uid()) = user_id);
create policy "expense_messages_insert_own" on public.expense_messages for insert to authenticated
  with check (
    (select auth.uid()) is not null
    and (select auth.uid()) = user_id
    and (bill_id is null or exists (select 1 from public.expense_bills b where b.id = bill_id and b.user_id = (select auth.uid())))
  );
create policy "expense_messages_delete_own" on public.expense_messages for delete to authenticated
  using ((select auth.uid()) is not null and (select auth.uid()) = user_id);
