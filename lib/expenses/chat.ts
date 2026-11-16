/**
 * The expense chatbot's replies. Storage and the photo reader are passed in, so this logic
 * is tested without a database or network.
 */
import { CATEGORIES, type Category, type EntryKind } from './categories.ts';
import { parseMessage, periodRange, round2, type Intent, type ParsedItem, type Payment, type Period } from './parse.ts';
import type { ReadBill } from './gemini.ts';
import { safeToSpend } from './insights.ts';

export type SavedEntry = { id: string; item: string; amount: number; kind: EntryKind; category: Category; spent_on: string };
export type SavedBill = { id: string; merchant: string | null; bill_date: string; total: number | null; payment: Payment | null; source: 'text' | 'photo' | 'sms'; entries: SavedEntry[] };
export type Summary = { label: string; from: string; to: string; spent: number; received: number; categories: { category: Category; amount: number; kind: EntryKind }[]; category: Category | null };

export type Store = {
  saveBill(bill: Omit<SavedBill, 'id' | 'entries'>, items: ParsedItem[]): Promise<SavedBill>;
  deleteLastBill(): Promise<SavedBill | null>;
  entriesBetween(from: string, to: string): Promise<Pick<SavedEntry, 'amount' | 'kind' | 'category'>[]>;
  getBudget?(): Promise<number | null>;
  setBudget?(amount: number | null): Promise<void>;
};
export type Reader = (input: { image?: { base64: string; mime: string }; text?: string }) => Promise<ReadBill>;
export type Reply = { text: string; bill?: SavedBill; summary?: Summary; removedBillId?: string; budgetChanged?: boolean };

export function inr(n: number) {
  const v = round2(n);
  return '₹' + v.toLocaleString('en-IN', { minimumFractionDigits: v % 1 ? 2 : 0, maximumFractionDigits: 2 });
}

export const HELP = [
  'Send me your spending like a message:',
  '• tea 20',
  '• petrol 500 card',
  '• yesterday groceries 1,240',
  '• salary 45000 credited (money received)',
  '• paste a whole bill or a bank/UPI SMS, or tap 📷 to send a bill photo',
  'Ask: "today", "this month", "food this month", "last month". Type "undo" to remove the last one.',
  'Set a monthly budget: "budget 20000". I will tell you how much is safe to spend each day.',
].join('\n');

export function summarize(rows: Pick<SavedEntry, 'amount' | 'kind' | 'category'>[], period: Period, category: Category | null, now: Date): Summary {
  const { from, to, label } = periodRange(period, now);
  const sums = new Map<Category, { amount: number; kind: EntryKind }>();
  let spent = 0, received = 0;
  for (const r of rows) {
    if (category && r.category !== category) continue;
    const amt = Number(r.amount);
    if (r.kind === 'income') received += amt; else spent += amt;
    const cur = sums.get(r.category) || { amount: 0, kind: r.kind };
    cur.amount += amt;
    sums.set(r.category, cur);
  }
  const categories = [...sums.entries()].map(([c, v]) => ({ category: c, amount: round2(v.amount), kind: v.kind })).sort((a, b) => (a.kind === b.kind ? b.amount - a.amount : a.kind === 'expense' ? -1 : 1));
  return { label, from, to, spent: round2(spent), received: round2(received), categories, category };
}

function summaryText(s: Summary) {
  const what = s.category ? `${s.category} ` : '';
  if (!s.spent && !s.received) return `${s.label}: no ${what ? what.toLowerCase() : ''}entries yet.`;
  const parts = [`${s.label}${s.category ? ` (${s.category})` : ''}: spent ${inr(s.spent)}`];
  if (s.received) parts.push(`received ${inr(s.received)}`);
  let text = parts.join(', ') + '.';
  if (s.received && !s.category) text += ` Balance ${s.received - s.spent < 0 ? '-' : ''}${inr(Math.abs(s.received - s.spent))}.`;
  const top = s.categories.filter((c) => c.kind === 'expense').slice(0, 4);
  if (top.length > 1) text += '\n' + top.map((c) => `${c.category} ${inr(c.amount)}`).join(' · ');
  return text;
}

function savedText(bill: SavedBill, billTotal: number | null) {
  const exp = bill.entries.filter((e) => e.kind === 'expense'), inc = bill.entries.filter((e) => e.kind === 'income');
  const expSum = round2(exp.reduce((s, e) => s + e.amount, 0)), incSum = round2(inc.reduce((s, e) => s + e.amount, 0));
  const lines: string[] = [];
  if (bill.entries.length === 1) {
    const e = bill.entries[0];
    lines.push(e.kind === 'income' ? `Added ${inr(e.amount)} received: ${e.item} (${e.category}).` : `Saved ${inr(e.amount)} for ${e.item} (${e.category}).`);
  } else {
    const from = bill.merchant ? ` from ${bill.merchant}` : '';
    if (exp.length) lines.push(`Saved ${exp.length} item${exp.length > 1 ? 's' : ''}${from}: ${inr(expSum)}.`);
    if (inc.length) lines.push(`Added ${inr(incSum)} received.`);
  }
  if (billTotal && exp.length > 1 && Math.abs(billTotal - expSum) >= 1) lines.push(`The bill total says ${inr(billTotal)} but the items add up to ${inr(expSum)}. Tap an item to fix it.`);
  return lines.join(' ');
}

/** Handles one chat message. `photo` is a bill image; `text` is what the user typed or pasted. */
export async function respond(
  input: { text?: string; photo?: { base64: string; mime: string } },
  deps: { store: Store; reader?: Reader | null; now?: Date },
): Promise<Reply> {
  const now = deps.now || new Date();
  const text = (input.text || '').trim();

  if (input.photo) {
    if (!deps.reader) return { text: 'Reading bill photos is not set up yet. You can type or paste the bill instead.' };
    const read = await deps.reader({ image: input.photo, text: text || undefined });
    if (!read.items.length) return { text: "I couldn't find a bill in that photo. Try a clearer, straight photo of the whole bill, or type it." };
    const bill = await deps.store.saveBill({ merchant: read.merchant, bill_date: read.date, total: read.total, payment: read.payment, source: 'photo' }, read.items);
    return { text: savedText(bill, read.total), bill };
  }

  let intent: Intent = parseMessage(text, now);
  if (intent.type === 'help') return { text: HELP };
  if (intent.type === 'undo') {
    const removed = await deps.store.deleteLastBill();
    if (!removed) return { text: 'There is nothing to undo.' };
    const total = removed.entries.reduce((s, e) => s + e.amount, 0);
    return { text: `Removed ${removed.entries.length > 1 ? `${removed.entries.length} items` : removed.entries[0]?.item || 'the last entry'} (${inr(total)}).`, removedBillId: removed.id };
  }
  if (intent.type === 'budget') {
    const { from, to } = periodRange('month', now);
    const spent = (await deps.store.entriesBetween(from, to)).filter((e) => e.kind === 'expense').reduce((s, e) => s + Number(e.amount), 0);
    const left = (b: number) => {
      const s = safeToSpend(b, spent, now);
      return s.left && s.left > 0
        ? `You have ${inr(s.left)} left: about ${inr(s.perDay || 0)} a day for the next ${s.daysLeft} day${s.daysLeft > 1 ? 's' : ''}.`
        : `You have already spent ${inr(spent)}, which is over this budget.`;
    };
    if (intent.amount === null) {
      const b = deps.store.getBudget ? await deps.store.getBudget() : null;
      return { text: b ? `Your monthly budget is ${inr(b)}. ${left(b)}` : 'No monthly budget yet. Type "budget 20000" to set one.' };
    }
    if (!deps.store.setBudget) return { text: 'Budgets are not available right now.' };
    if (intent.amount === 0) { await deps.store.setBudget(null); return { text: 'Monthly budget removed.', budgetChanged: true }; }
    if (!(intent.amount >= 100 && intent.amount < 100_000_000)) return { text: 'Enter a budget of at least ₹100, like "budget 20000".' };
    await deps.store.setBudget(intent.amount);
    return { text: `Monthly budget set to ${inr(intent.amount)}. ${left(intent.amount)}`, budgetChanged: true };
  }
  if (intent.type === 'summary') {
    const { from, to } = periodRange(intent.period, now);
    const rows = await deps.store.entriesBetween(from, to);
    const summary = summarize(rows, intent.period, intent.category, now);
    return { text: summaryText(summary), summary };
  }
  if (intent.type === 'unknown' && deps.reader && /[a-z஀-௿]{3,}/i.test(text) && /\d|ஆயிரம்|hundred|thousand/i.test(text)) {
    // Messy text the free rules could not read: ask the AI reader
    const read = await deps.reader({ text });
    if (read.items.length) intent = { type: 'entries', items: read.items, merchant: read.merchant, date: read.date, payment: read.payment, billTotal: read.total };
  }
  if (intent.type !== 'entries') return { text: "I didn't catch an amount. Try \"tea 20\" or \"salary 45000 credited\". Type help for more." };

  const sms = intent.items.length === 1 && text.length > 35 && /debited|credited|spent|txn/i.test(text);
  const bill = await deps.store.saveBill(
    { merchant: intent.merchant, bill_date: intent.date, total: intent.billTotal, payment: intent.payment, source: sms ? 'sms' : 'text' },
    intent.items,
  );
  return { text: savedText(bill, intent.billTotal), bill };
}

export const CATEGORY_LIST: readonly Category[] = CATEGORIES;
