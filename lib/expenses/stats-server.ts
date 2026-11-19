import type { SupabaseClient } from '@supabase/supabase-js';
import { summarize } from './chat.ts';
import { buildStats, readBank, readBudget, type BankBalance, type Stats } from './insights.ts';
import { periodRange } from './parse.ts';
import { loadHabitData, supabaseStore } from './store.ts';

/** Everything the money card shows, for the logged-in user. Budget/bank can be passed when just changed. */
export async function loadStats(
  supabase: SupabaseClient,
  user: { id: string; user_metadata?: Record<string, unknown> | null },
  current?: { budget?: number | null; bank?: BankBalance | null },
): Promise<Stats> {
  const budget = current && 'budget' in current ? current.budget ?? null : readBudget(user.user_metadata);
  const bank = current && 'bank' in current ? current.bank ?? null : readBank(user.user_metadata);
  const store = supabaseStore(supabase, user.id, budget, bank);
  const range = periodRange('month');
  const [monthRows, habit, bankRows] = await Promise.all([
    store.entriesBetween(range.from, range.to).catch(() => []),
    loadHabitData(supabase),
    bank && store.entriesSince ? store.entriesSince(bank.setAt).catch(() => []) : Promise.resolve([]),
  ]);
  const month = summarize(monthRows, 'month', null, new Date());
  return buildStats({ ...habit, bank: { base: bank, rows: bankRows }, spent: month.spent, received: month.received, budget });
}
