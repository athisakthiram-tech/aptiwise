/* oxlint-disable typescript/no-floating-promises */
import assert from 'node:assert/strict';
import test from 'node:test';
import { respond, type SavedBill, type Store } from '../lib/expenses/chat.ts';
import { currentBank, readBank, type BankBalance } from '../lib/expenses/insights.ts';
import { parseMessage } from '../lib/expenses/parse.ts';

const NOW = new Date('2026-11-19T03:00:00Z'); // 19 Nov, 8:30 am India

function entries(text: string) {
  const r = parseMessage(text, NOW);
  assert.equal(r.type, 'entries', text);
  return (r as Extract<ReturnType<typeof parseMessage>, { type: 'entries' }>).items.map((i) => [i.item, i.amount, i.kind]);
}

test('a bank balance is never saved as an expense', () => {
  for (const t of ['bank balance 25000', 'balance 25000', 'my balance is 25,000', 'Bank Balance: Rs.25,000/-', 'i have 25000 in bank', 'bank 25000', 'available balance ₹25000', 'இருப்பு 25000']) {
    assert.deepEqual(parseMessage(t, NOW), { type: 'balance', amount: 25000 }, t);
  }
  assert.deepEqual(parseMessage('balance', NOW), { type: 'balance', amount: null });
  assert.deepEqual(parseMessage('remove balance', NOW), { type: 'balance', amount: null, clear: true });
  assert.deepEqual(parseMessage('bank balance 0', NOW), { type: 'balance', amount: 0 });
});

test('one line with several items is split into items', () => {
  assert.deepEqual(entries('rice 300 oil 200 dal 150'), [['rice', 300, 'expense'], ['oil', 200, 'expense'], ['dal', 150, 'expense']]);
  assert.deepEqual(entries('20 tea 40 snacks'), [['tea', 20, 'expense'], ['snacks', 40, 'expense']]);
  assert.deepEqual(entries('rice-300, oil-200'), [['rice', 300, 'expense'], ['oil', 200, 'expense']]);
  assert.deepEqual(entries('rice 5kg 320 oil 1l 145'), [['rice 5kg', 320, 'expense'], ['oil 1l', 145, 'expense']]);
  assert.deepEqual(entries('salary 45000, rent 12000'), [['salary', 45000, 'income'], ['rent', 12000, 'expense']]);
  // still one item
  assert.deepEqual(entries('rent 12000 for 2 months'), [['rent 2 months', 12000, 'expense']]);
  assert.deepEqual(entries('milk 2 x 27 = 54'), [['milk 2', 54, 'expense']]);
  assert.deepEqual(entries('petrol 500 card yesterday'), [['petrol', 500, 'expense']]);
});

test('bank balance maths: spending takes off, money received adds, older entries do not count', () => {
  const base: BankBalance = { amount: 25000, setAt: '2026-11-19T03:00:00.000Z' };
  const rows = [
    { amount: 500, kind: 'expense', spent_on: '2026-11-19', created_at: '2026-11-19T04:00:00Z' },
    { amount: 45000, kind: 'income', spent_on: '2026-11-19', created_at: '2026-11-19T05:00:00Z' },
    { amount: 999, kind: 'expense', spent_on: '2026-11-19', created_at: '2026-11-19T02:00:00Z' }, // logged before the balance
    { amount: 300, kind: 'expense', spent_on: '2026-11-18', created_at: '2026-11-19T06:00:00Z' }, // "yesterday": already in the bank balance
  ];
  assert.deepEqual(currentBank(base, rows), { balance: 69500, spent: 500, received: 45000 });
  assert.equal(currentBank(null, rows), null);
  assert.deepEqual(readBank({ bank_balance: { amount: 25000, set_at: '2026-11-19T03:00:00Z' } }), { amount: 25000, setAt: '2026-11-19T03:00:00Z' });
  assert.equal(readBank({ bank_balance: null }), null);
  assert.equal(readBank({ bank_balance: { amount: 'x', set_at: 'y' } }), null);
});

function memoryStore() {
  const bills: SavedBill[] = [];
  let bank: BankBalance | null = null;
  let clock = Date.parse('2026-11-19T03:00:00Z');
  const tick = () => new Date((clock += 1000)).toISOString();
  const store: Store = {
    async saveBill(bill, items) {
      const created_at = tick();
      const b: SavedBill = { ...bill, created_at, id: 'b' + bills.length, entries: items.map((it, i) => ({ id: `b${bills.length}e${i}`, created_at, ...it, spent_on: bill.bill_date })) };
      bills.push(b);
      return b;
    },
    async deleteLastBill() { return bills.pop() || null; },
    async entriesBetween(from, to) { return bills.flatMap((b) => b.entries).filter((e) => e.spent_on >= from && e.spent_on <= to); },
    async getBalance() { return bank; },
    async setBalance(v) { bank = v; },
    async entriesSince(setAt) { return bills.flatMap((b) => b.entries.map((e) => ({ amount: e.amount, kind: e.kind, spent_on: e.spent_on, created_at: e.created_at! }))).filter((e) => e.created_at > setAt); },
  };
  return { store, bills, getBank: () => bank, tick };
}

test('chat: set the balance, spend, receive, ask', async () => {
  const { store, bills, getBank, tick } = memoryStore();
  const say = async (text: string) => respond({ text }, { store, now: new Date(tick()) });
  const set = await say('bank balance 25000');
  assert.equal(set.text, 'Bank balance set to ₹25,000. This is not an expense.\nFrom now on, what you spend comes off it and money you receive is added.');
  assert.equal(set.balanceChanged, true);
  assert.equal(bills.length, 0); // nothing saved as an expense
  await say('petrol 500');
  await say('salary 45000 credited');
  const show = await say('balance');
  assert.equal(show.text, 'Your bank balance is ₹69,500.\nStarted at ₹25,000 on 19 Nov, then spent ₹500 and received ₹45,000.');
  await say('remove balance');
  assert.equal(getBank(), null);
  assert.match((await say('balance')).text, /^No bank balance yet/);
});

test('chat: a bank SMS updates the balance to what the bank says, without counting that SMS twice', async () => {
  const { store, getBank, tick } = memoryStore();
  const say = async (text: string) => respond({ text }, { store, now: new Date(tick()) });
  await say('bank balance 10000');
  const r = await say('Rs.250.00 debited from A/c XX1234 on 19-11-26 to VPA swiggy@icici. UPI Ref 631245789012. Avl Bal Rs 9,640.50');
  assert.match(r.text, /^Saved ₹250 for swiggy \(Food\)\.\nBank balance updated to ₹9,640\.50 from the SMS\.$/);
  assert.equal(getBank()?.amount, 9640.5);
  assert.match((await say('balance')).text, /^Your bank balance is ₹9,640\.50\./);
  await say('tea 20');
  assert.match((await say('balance')).text, /^Your bank balance is ₹9,620\.50\./);
});
