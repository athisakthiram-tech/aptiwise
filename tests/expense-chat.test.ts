/* oxlint-disable typescript/no-floating-promises */
import assert from 'node:assert/strict';
import test from 'node:test';
import { respond, inr, type SavedBill, type Store } from '../lib/expenses/chat.ts';
import { cleanGeminiBill, readWithGemini, GeminiError } from '../lib/expenses/gemini.ts';

const NOW = new Date('2026-11-16T15:00:00Z');

function memoryStore() {
  const bills: SavedBill[] = [];
  let n = 0;
  const store: Store = {
    async saveBill(bill, items) {
      const id = `b${++n}`;
      const saved: SavedBill = { ...bill, id, entries: items.map((it, i) => ({ id: `${id}e${i}`, item: it.item, amount: it.amount, kind: it.kind, category: it.category, spent_on: bill.bill_date })) };
      bills.push(saved);
      return saved;
    },
    async deleteLastBill() { return bills.pop() || null; },
    async entriesBetween(from, to) { return bills.flatMap((b) => b.entries).filter((e) => e.spent_on >= from && e.spent_on <= to); },
  };
  return { store, bills };
}

test('indian rupee formatting', () => {
  assert.equal(inr(120000), '₹1,20,000');
  assert.equal(inr(944.5), '₹944.50');
  assert.equal(inr(20), '₹20');
});

test('saving, summarising and undo through the chat', async () => {
  const { store, bills } = memoryStore();
  const say = (text: string) => respond({ text }, { store, now: NOW });
  assert.equal((await say('tea 20')).text, 'Saved ₹20 for tea (Food).');
  assert.equal((await say('petrol 500 card')).text, 'Saved ₹500 for petrol (Transport).');
  assert.equal(bills[1].payment, 'card');
  assert.equal((await say('salary 45000 credited')).text, 'Added ₹45,000 received: salary (Salary).');
  const yest = await say('yesterday snacks 80');
  assert.equal(yest.bill?.bill_date, '2026-11-15');

  const today = await say('today');
  assert.equal(today.summary?.spent, 520);
  assert.equal(today.summary?.received, 45000);
  assert.match(today.text, /^Today: spent ₹520, received ₹45,000\. Balance ₹44,480\.\nTransport ₹500 · Food ₹20$/);

  const food = await say('food this month');
  assert.equal(food.text, 'This month (Food): spent ₹100.');

  const undo = await say('undo');
  assert.equal(undo.text, 'Removed snacks (₹80).');
  assert.equal(bills.length, 3);
  assert.equal((await say('help')).text.startsWith('Send me your spending'), true);
  assert.match((await say('hello there')).text, /^Send me/);
  assert.match((await say('blah blah')).text, /didn't catch an amount/);
});

test('a pasted bill is saved as one bill with many items and a total check', async () => {
  const { store, bills } = memoryStore();
  const r = await respond({ text: 'Hotel Annapoorna\nGhee Roast 2 180\nFilter Coffee 2 60\nMini Meals 1 150\nTotal 450' }, { store, now: NOW });
  assert.equal(bills.length, 1);
  assert.equal(bills[0].merchant, 'Hotel Annapoorna');
  assert.equal(bills[0].entries.length, 3);
  assert.equal(r.text, 'Saved 3 items from Hotel Annapoorna: ₹390. The bill total says ₹450 but the items add up to ₹390. Tap an item to fix it.');
});

test('bill photos go to the reader; without a reader the user is told', async () => {
  const { store, bills } = memoryStore();
  const none = await respond({ photo: { base64: 'AAAA', mime: 'image/jpeg' } }, { store, now: NOW });
  assert.match(none.text, /not set up/);
  const reader = async () => ({ merchant: 'DMart', date: '2026-11-14', total: 610, payment: 'upi' as const, items: [
    { item: 'Rice', amount: 400, kind: 'expense' as const, category: 'Groceries' as const },
    { item: 'Soap', amount: 210, kind: 'expense' as const, category: 'Groceries' as const },
  ] });
  const r = await respond({ photo: { base64: 'AAAA', mime: 'image/jpeg' } }, { store, reader, now: NOW });
  assert.equal(r.text, 'Saved 2 items from DMart: ₹610.');
  assert.equal(bills[0].source, 'photo');
  assert.equal(bills[0].bill_date, '2026-11-14');
  const empty = await respond({ photo: { base64: 'AAAA', mime: 'image/jpeg' } }, { store, reader: async () => ({ merchant: null, date: '2026-11-16', total: null, payment: null, items: [] }), now: NOW });
  assert.match(empty.text, /couldn't find a bill/);
});

test('messy text falls back to the AI reader only when the rules fail', async () => {
  const { store } = memoryStore();
  let calls = 0;
  const reader = async () => { calls++; return { merchant: null, date: '2026-11-16', total: null, payment: null, items: [{ item: 'Ravi', amount: 500, kind: 'expense' as const, category: 'Other' as const }] }; };
  await respond({ text: 'tea 20' }, { store, reader, now: NOW });
  assert.equal(calls, 0);
  const r = await respond({ text: 'gave ravi five hundred' }, { store, reader, now: NOW });
  assert.equal(calls, 1);
  assert.match(r.text, /Saved ₹500/);
});

test('Gemini output is cleaned: bad items dropped, categories and dates checked', () => {
  const b = cleanGeminiBill({
    merchant: '  Apollo Pharmacy ', date: '2027-01-01', total: 523.5, payment: 'wallet',
    items: [
      { name: 'Dolo 650', amount: 30, kind: 'expense', category: 'Health' },
      { name: '', amount: 10, kind: 'expense', category: 'Food' },
      { name: 'Negative', amount: -5, kind: 'expense', category: 'Food' },
      { name: 'Bandage', amount: '45.555', kind: 'expense', category: 'Medicines' },
      { name: 'Salary', amount: 1000, kind: 'expense', category: 'Salary' },
    ],
  }, NOW);
  assert.equal(b.merchant, 'Apollo Pharmacy');
  assert.equal(b.date, '2026-11-16'); // future date replaced with today
  assert.equal(b.payment, null);
  assert.deepEqual(b.items.map((i) => [i.item, i.amount, i.kind, i.category]), [
    ['Dolo 650', 30, 'expense', 'Health'],
    ['Bandage', 45.56, 'expense', 'Other'],
    ['Salary', 1000, 'income', 'Salary'],
  ]);
  assert.deepEqual(cleanGeminiBill('nonsense', NOW).items, []);
});

test('Gemini request: key in header (not URL), image sent inline, quota error mapped', async () => {
  let seen: { url: string; init: RequestInit } | null = null;
  const fetchImpl = (async (url: string, init: RequestInit) => {
    seen = { url, init };
    return new Response(JSON.stringify({ candidates: [{ content: { parts: [{ text: '{"merchant":"DMart","items":[{"name":"Rice","amount":400,"kind":"expense","category":"Groceries"}]}' }] } }] }), { status: 200 });
  }) as unknown as typeof fetch;
  const r = await readWithGemini({ image: { base64: 'QUJD', mime: 'image/jpeg' } }, { apiKey: 'secret-key', now: NOW, fetchImpl });
  assert.equal(r.items[0].item, 'Rice');
  assert.ok(seen);
  const s = seen as { url: string; init: RequestInit };
  assert.equal(s.url, 'https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent');
  assert.doesNotMatch(s.url, /secret-key/);
  assert.equal((s.init.headers as Record<string, string>)['x-goog-api-key'], 'secret-key');
  const body = JSON.parse(s.init.body as string);
  assert.equal(body.contents[0].parts[1].inline_data.data, 'QUJD');
  assert.equal(body.generationConfig.responseMimeType, 'application/json');

  const quota = (async () => new Response('{}', { status: 429 })) as unknown as typeof fetch;
  await assert.rejects(readWithGemini({ text: 'x' }, { apiKey: 'k', fetchImpl: quota }), (e: unknown) => e instanceof GeminiError && e.code === 'quota');
  const junk = (async () => new Response(JSON.stringify({ candidates: [{ content: { parts: [{ text: 'not json' }] } }] }), { status: 200 })) as unknown as typeof fetch;
  await assert.rejects(readWithGemini({ text: 'x' }, { apiKey: 'k', fetchImpl: junk }), (e: unknown) => e instanceof GeminiError && e.code === 'bad_response');
});
