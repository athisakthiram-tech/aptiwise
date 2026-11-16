/**
 * Habit helpers for the expense chat:
 *  - streak: days in a row the user logged something (India time)
 *  - safe to spend: what is left of the monthly budget, per remaining day
 *  - quick items: the user's most repeated entries, for one-tap logging
 */
import { istDate, round2 } from './parse.ts';

export type Stats = {
  streak: number;
  loggedToday: boolean;
  budget: number | null;
  spent: number;
  received: number;
  left: number | null;
  perDay: number | null;
  daysLeft: number;
  quick: string[];
};

export const STREAK_MILESTONES = [3, 7, 14, 30, 50, 100, 200, 365];

/** Days in a row with at least one entry, ending today (or yesterday if nothing is logged yet today). */
export function streakFrom(createdAts: string[], now: Date) {
  const days = new Set(createdAts.map((iso) => istDate(new Date(iso))));
  const today = istDate(now);
  const loggedToday = days.has(today);
  let streak = 0;
  for (let k = loggedToday ? 0 : -1; days.has(istDate(now, k)); k--) streak++;
  return { streak, loggedToday };
}

export function daysLeftInMonth(now: Date) {
  const [y, m, d] = istDate(now).split('-').map(Number);
  const last = new Date(Date.UTC(y, m, 0)).getUTCDate();
  return last - d + 1; // including today
}

export function safeToSpend(budget: number | null, spent: number, now: Date) {
  const daysLeft = daysLeftInMonth(now);
  if (!budget || budget <= 0) return { left: null, perDay: null, daysLeft };
  const left = round2(budget - spent);
  return { left, perDay: left > 0 ? Math.floor(left / daysLeft) : 0, daysLeft };
}

/** Most repeated "item amount" pairs (at least twice), newest first on ties. Rows are newest first. */
export function quickItems(rows: { item: string; amount: number; kind: string }[], max = 4): string[] {
  const seen = new Map<string, { text: string; count: number; order: number }>();
  rows.forEach((r, i) => {
    if (r.kind !== 'expense') return;
    const name = r.item.trim().toLowerCase().replace(/\s+/g, ' ');
    if (!name || name.length > 24 || name === 'expense' || name === 'tax & charges' || name === 'payment') return;
    const amount = Number(r.amount);
    const text = `${name} ${Number.isInteger(amount) ? amount : amount.toFixed(2)}`;
    const cur = seen.get(text);
    if (cur) cur.count++;
    else seen.set(text, { text, count: 1, order: i });
  });
  return [...seen.values()].filter((v) => v.count >= 2).sort((a, b) => b.count - a.count || a.order - b.order).slice(0, max).map((v) => v.text);
}

export function readBudget(metadata: Record<string, unknown> | undefined | null): number | null {
  const b = Number(metadata?.monthly_budget);
  return b > 0 && b < 100_000_000 ? b : null;
}

export function buildStats(input: {
  billCreatedAts: string[];
  recentEntries: { item: string; amount: number; kind: string }[];
  spent: number;
  received: number;
  budget: number | null;
  now?: Date;
}): Stats {
  const now = input.now || new Date();
  const { streak, loggedToday } = streakFrom(input.billCreatedAts, now);
  const s = safeToSpend(input.budget, input.spent, now);
  return { streak, loggedToday, budget: input.budget, spent: input.spent, received: input.received, left: s.left, perDay: s.perDay, daysLeft: s.daysLeft, quick: quickItems(input.recentEntries) };
}

/** A short cheer when a save reaches a streak milestone. */
export function milestoneLine(before: number, after: number): string | null {
  if (after <= before) return null;
  if (!STREAK_MILESTONES.includes(after)) return null;
  if (after >= 30) return `🔥 ${after}-day streak! You've tracked your money every day for ${after} days. That's a real habit now.`;
  if (after >= 7) return `🔥 ${after}-day streak! A full week of knowing where your money goes.`;
  return `🔥 ${after}-day streak! Keep it going tomorrow.`;
}
