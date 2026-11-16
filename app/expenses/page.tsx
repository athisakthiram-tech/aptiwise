import type { Metadata, Viewport } from 'next';
import { ExpenseChat, type ChatMessage } from '@/components/expense-chat';
import { requireUser } from '@/lib/auth';
import { summarize, type Summary } from '@/lib/expenses/chat';
import { istDate, periodRange } from '@/lib/expenses/parse';
import { buildStats, readBudget } from '@/lib/expenses/insights';
import { loadBills, loadHabitData, supabaseStore } from '@/lib/expenses/store';

export const dynamic = 'force-dynamic';
export const metadata: Metadata = {
  title: 'Expenses',
  robots: { index: false, follow: false },
  manifest: '/money.webmanifest',
};
export const viewport: Viewport = { themeColor: '#0f766e', interactiveWidget: 'resizes-content' };

type Row = { id: number; role: 'user' | 'bot'; body: string; bill_id: string | null; data: { summary?: Summary } | null; created_at: string };

export default async function ExpensesPage() {
  const { supabase, user, name } = await requireUser('/expenses');
  const { data } = await supabase
    .from('expense_messages')
    .select('id,role,body,bill_id,data,created_at')
    .order('id', { ascending: false })
    .limit(80);
  const rows = ((data || []) as Row[]).reverse();
  const bills = await loadBills(supabase, [...new Set(rows.map((r) => r.bill_id).filter((id): id is string => Boolean(id)))]);
  const messages: ChatMessage[] = rows.map((r) => {
    const bill = r.bill_id ? bills[r.bill_id] ?? null : null;
    return {
      id: r.id,
      role: r.role,
      body: r.body,
      created_at: r.created_at,
      bill: bill && bill.entries.length ? bill : null,
      summary: r.data?.summary ?? null,
      // A "Saved…" reply whose bill was later removed
      removed: r.role === 'bot' && !r.data && (!bill || !bill.entries.length) && /^(Saved|Added)\b/.test(r.body),
    };
  });
  const range = periodRange('month');
  const [monthRows, habit] = await Promise.all([supabaseStore(supabase, user.id).entriesBetween(range.from, range.to).catch(() => []), loadHabitData(supabase)]);
  const month = summarize(monthRows, 'month', null, new Date());
  const stats = buildStats({ ...habit, spent: month.spent, received: month.received, budget: readBudget(user.user_metadata) });
  const monthLabel = new Date(istDate(new Date()) + 'T00:00:00').toLocaleDateString('en-IN', { month: 'short' });
  return <ExpenseChat initialMessages={messages} initialStats={stats} monthLabel={monthLabel} name={name} />;
}
