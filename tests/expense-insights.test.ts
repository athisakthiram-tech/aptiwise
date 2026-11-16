/* oxlint-disable typescript/no-floating-promises */
import assert from 'node:assert/strict';
import test from 'node:test';
import { buildStats, milestoneLine, quickItems, readBudget, safeToSpend, streakFrom } from '../lib/expenses/insights.ts';
import { parseMessage } from '../lib/expenses/parse.ts';
import { respond, type SavedBill, type Store } from '../lib/expenses/chat.ts';

const NOW = new Date('2026-11-16T15:00:00Z'); // 16 Nov, 8:30 pm India

test('streak counts days in a row in India time', () => {
  const at = (d: string, t = '06:00') => `${d}T${t}:00Z`;
  assert.deepEqual(streakFrom([at('2026-11-16'), at('2026-11-15'), at('2026-11-14'), at('2026-11-12')], NOW), { streak: 3, loggedToday: true });
  // nothing yet today: the streak from yesterday still counts
  assert.deepEqual(streakFrom([at('2026-11-15'), at('2026-11-14')], NOW), { streak: 2, loggedToday: false });
  assert.deepEqual(streakFrom([at('2026-11-13')], NOW), { streak: 0, loggedToday: false });
  // 7 pm UTC on 15 Nov is 12:30 am on 16 Nov in India
  assert.deepEqual(streakFrom(['2026-11-15T19:00:00Z'], NOW), { streak: 1, loggedToday: true });
  assert.deepEqual(streakFrom([], NOW), { streak: 0, loggedToday: false });
});

test('safe to spend per remaining day', () => {
  assert.deepEqual(safeToSpend(20000, 8000, NOW), { left: 12000, perDay: 800, daysLeft: 15 });
  assert.deepEqual(safeToSpend(20000, 25000, NOW), { left: -5000, perDay: 0, daysLeft: 15 });
  assert.deepEqual(safeToSpend(null, 100, NOW), { left: null, perDay: null, daysLeft: 15 });
});

test('quick items: repeated expenses only, most frequent first', () => {
  const rows = [
    { item: 'Tea', amount: 20, kind: 'expense' }, { item: 'petrol', amount: 500, kind: 'expense' }, { item: 'tea', amount: 20, kind: 'expense' },
    { item: 'Salary', amount: 45000, kind: 'income' }, { item: 'Salary', amount: 45000, kind: 'income' },
    { item: 'petrol', amount: 500, kind: 'expense' }, { item: 'tea', amount: 20, kind: 'expense' }, { item: 'cake', amount: 400, kind: 'expense' },
    { item: 'Tax & charges', amount: 12, kind: 'expense' }, { item: 'Tax & charges', amount: 12, kind: 'expense' },
  ];
  assert.deepEqual(quickItems(rows), ['tea 20', 'petrol 500']);
});

test('budget messages and saved budget', () => {
  assert.deepEqual(parseMessage('budget 20000', NOW), { type: 'budget', amount: 20000 });
  assert.deepEqual(parseMessage('Set monthly budget to ₹25,000', NOW), { type: 'budget', amount: 25000 });
  assert.deepEqual(parseMessage('budget', NOW), { type: 'budget', amount: null });
  assert.deepEqual(parseMessage('remove budget', NOW), { type: 'budget', amount: 0 });
  assert.equal(parseMessage('rent 12000', NOW).type, 'entries');
  assert.equal(readBudget({ monthly_budget: 20000 }), 20000);
  assert.equal(readBudget({ monthly_budget: 'x' }), null);
  assert.equal(readBudget(undefined), null);
});

test('setting a budget through the chat', async () => {
  const bills: SavedBill[] = [];
  let budget: number | null = null;
  const store: Store = {
    async saveBill(bill, items) { const b = { ...bill, id: 'b' + bills.length, entries: items.map((it, i) => ({ id: 'e' + i, ...it, spent_on: bill.bill_date })) }; bills.push(b); return b; },
    async deleteLastBill() { return bills.pop() || null; },
    async entriesBetween(from, to) { return bills.flatMap((b) => b.entries).filter((e) => e.spent_on >= from && e.spent_on <= to); },
    async getBudget() { return budget; },
    async setBudget(a) { budget = a; },
  };
  await respond({ text: 'groceries 8000' }, { store, now: NOW });
  assert.equal((await respond({ text: 'budget' }, { store, now: NOW })).text, 'No monthly budget yet. Type "budget 20000" to set one.');
  const r = await respond({ text: 'budget 20000' }, { store, now: NOW });
  assert.equal(r.text, 'Monthly budget set to ₹20,000. You have ₹12,000 left: about ₹800 a day for the next 15 days.');
  assert.equal(budget, 20000);
  assert.equal(r.budgetChanged, true);
  assert.match((await respond({ text: 'budget 50' }, { store, now: NOW })).text, /at least ₹100/);
  assert.equal((await respond({ text: 'remove budget' }, { store, now: NOW })).text, 'Monthly budget removed.');
  assert.equal(budget, null);
});

test('stats and streak milestones', () => {
  const s = buildStats({ billCreatedAts: ['2026-11-16T05:00:00Z'], recentEntries: [], spent: 1000, received: 0, budget: 3000, now: NOW });
  assert.equal(s.streak, 1); assert.equal(s.perDay, 133); assert.equal(s.left, 2000);
  assert.match(milestoneLine(2, 3) || '', /3-day streak/);
  assert.match(milestoneLine(6, 7) || '', /full week/);
  assert.equal(milestoneLine(3, 3), null);
  assert.equal(milestoneLine(4, 5), null);
});
