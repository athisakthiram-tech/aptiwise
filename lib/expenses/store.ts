import type { SupabaseClient } from '@supabase/supabase-js';
import type { SavedBill, SavedEntry, Store } from './chat.ts';
import { isCategory, type Category } from './categories.ts';
import type { BankBalance } from './insights.ts';

type EntryRow = { created_at?: string; id: string; bill_id: string; item: string; amount: number | string; kind: 'expense' | 'income'; category: string; spent_on: string };
type BillRow = { created_at?: string; id: string; merchant: string | null; bill_date: string; total: number | string | null; payment: SavedBill['payment']; source: SavedBill['source'] };

export function toEntry(r: EntryRow): SavedEntry {
  return { created_at: r.created_at, id: r.id, item: r.item, amount: Number(r.amount), kind: r.kind, category: (isCategory(r.category) ? r.category : 'Other') as Category, spent_on: r.spent_on };
}
export function toBill(b: BillRow, entries: EntryRow[]): SavedBill {
  return { created_at: b.created_at, id: b.id, merchant: b.merchant, bill_date: b.bill_date, total: b.total == null ? null : Number(b.total), payment: b.payment, source: b.source, entries: entries.filter((e) => e.bill_id === b.id).map(toEntry) };
}
const BILL_COLS = 'id,merchant,bill_date,total,payment,source,created_at';
const ENTRY_COLS = 'id,bill_id,item,amount,kind,category,spent_on,created_at';

/** Storage for the chat, as the logged-in user (database rules keep each user's rows private). */
export function supabaseStore(supabase: SupabaseClient, userId: string, budget: number | null = null, bank: BankBalance | null = null): Store {
  let currentBudget = budget;
  let currentBank = bank;
  return {
    async getBalance() { return currentBank; },
    async setBalance(value) {
      // Kept on the user's own account (auth user metadata)
      const { error } = await supabase.auth.updateUser({ data: { bank_balance: value ? { amount: value.amount, set_at: value.setAt } : null } });
      if (error) throw new Error('Could not save the balance: ' + error.message);
      currentBank = value;
    },
    async entriesSince(setAt) {
      const { data, error } = await supabase.from('expense_entries').select('amount,kind,spent_on,created_at').gt('created_at', setAt).limit(20000);
      if (error) throw new Error('Could not read entries: ' + error.message);
      return (data || []).map((r) => ({ amount: Number(r.amount), kind: String(r.kind), spent_on: String(r.spent_on), created_at: String(r.created_at) }));
    },
    async getBudget() { return currentBudget; },
    async setBudget(amount) {
      // Kept on the user's own account (auth user metadata), so no extra table is needed
      const { error } = await supabase.auth.updateUser({ data: { monthly_budget: amount } });
      if (error) throw new Error('Could not save the budget: ' + error.message);
      currentBudget = amount;
    },
    async saveBill(bill, items) {
      const { data: b, error } = await supabase
        .from('expense_bills')
        .insert({ user_id: userId, merchant: bill.merchant, bill_date: bill.bill_date, total: bill.total, payment: bill.payment, source: bill.source })
        .select(BILL_COLS)
        .single();
      if (error || !b) throw new Error('Could not save the bill: ' + (error?.message || 'no row'));
      const { data: rows, error: e2 } = await supabase
        .from('expense_entries')
        .insert(items.map((it) => ({ user_id: userId, bill_id: b.id, kind: it.kind, item: it.item, amount: it.amount, category: it.category, spent_on: bill.bill_date })))
        .select(ENTRY_COLS);
      if (e2 || !rows) {
        await supabase.from('expense_bills').delete().eq('id', b.id);
        throw new Error('Could not save the items: ' + (e2?.message || 'no rows'));
      }
      return toBill(b as BillRow, rows as EntryRow[]);
    },
    async deleteLastBill() {
      const { data: b } = await supabase.from('expense_bills').select(BILL_COLS).order('created_at', { ascending: false }).limit(1).maybeSingle();
      if (!b) return null;
      const { data: rows } = await supabase.from('expense_entries').select(ENTRY_COLS).eq('bill_id', b.id);
      const { error } = await supabase.from('expense_bills').delete().eq('id', b.id);
      if (error) throw new Error('Could not undo: ' + error.message);
      return toBill(b as BillRow, (rows || []) as EntryRow[]);
    },
    async entriesBetween(from, to) {
      const { data, error } = await supabase.from('expense_entries').select('amount,kind,category').gte('spent_on', from).lte('spent_on', to).limit(10000);
      if (error) throw new Error('Could not read entries: ' + error.message);
      return (data || []).map((r) => ({ amount: Number(r.amount), kind: r.kind as 'expense' | 'income', category: (isCategory(r.category) ? r.category : 'Other') as Category }));
    },
  };
}

/** Bills with their items, for the chat history */
export async function loadBills(supabase: SupabaseClient, ids: string[]): Promise<Record<string, SavedBill>> {
  if (!ids.length) return {};
  const [{ data: bills }, { data: rows }] = await Promise.all([
    supabase.from('expense_bills').select(BILL_COLS).in('id', ids),
    supabase.from('expense_entries').select(ENTRY_COLS).in('bill_id', ids).order('created_at', { ascending: true }),
  ]);
  const out: Record<string, SavedBill> = {};
  for (const b of (bills || []) as BillRow[]) out[b.id] = toBill(b, (rows || []) as EntryRow[]);
  return out;
}

/** What the habit card needs: when bills were saved (streak) and recent items (quick buttons). */
export async function loadHabitData(supabase: SupabaseClient) {
  const since = new Date(Date.now() - 400 * 86400_000).toISOString();
  const recent = new Date(Date.now() - 60 * 86400_000).toISOString().slice(0, 10);
  const [{ data: bills }, { data: entries }] = await Promise.all([
    supabase.from('expense_bills').select('created_at').gte('created_at', since).order('created_at', { ascending: false }).limit(3000),
    supabase.from('expense_entries').select('item,amount,kind').gte('spent_on', recent).order('created_at', { ascending: false }).limit(1500),
  ]);
  return {
    billCreatedAts: (bills || []).map((b) => String(b.created_at)),
    recentEntries: (entries || []).map((e) => ({ item: String(e.item), amount: Number(e.amount), kind: String(e.kind) })),
  };
}
