/* oxlint-disable typescript/no-floating-promises */
import assert from 'node:assert/strict';
import test from 'node:test';
import { parseMessage, periodRange, istDate } from '../lib/expenses/parse.ts';

const NOW = new Date('2026-11-16T15:00:00Z'); // 16 Nov 2026, 8:30 pm in India

function entries(text: string) {
  const r = parseMessage(text, NOW);
  assert.equal(r.type, 'entries', `expected entries for: ${text} (got ${r.type})`);
  return r as Extract<ReturnType<typeof parseMessage>, { type: 'entries' }>;
}

test('one simple expense', () => {
  const r = entries('tea 20');
  assert.deepEqual(r.items, [{ item: 'tea', amount: 20, kind: 'expense', category: 'Food' }]);
  assert.equal(r.date, '2026-11-16');
});

test('amount first, rupee signs, commas and payment method', () => {
  assert.deepEqual(entries('₹1,250 petrol card').items[0], { item: 'petrol', amount: 1250, kind: 'expense', category: 'Transport' });
  assert.equal(entries('₹1,250 petrol card').payment, 'card');
  assert.equal(entries('Rs.500 groceries gpay').payment, 'upi');
  assert.equal(entries('Rs.500 groceries gpay').items[0].amount, 500);
  assert.equal(entries('rent 12,000/-').items[0].amount, 12000);
  assert.equal(entries('rent 1,20,000').items[0].amount, 120000);
});

test('several items on one line', () => {
  const r = entries('tea 20, snacks 40 and auto 60');
  assert.deepEqual(r.items.map((i) => [i.item, i.amount, i.category]), [['tea', 20, 'Food'], ['snacks', 40, 'Food'], ['auto', 60, 'Transport']]);
});

test('money received is income (credit)', () => {
  assert.deepEqual(entries('salary 45000 credited').items[0], { item: 'salary', amount: 45000, kind: 'income', category: 'Salary' });
  assert.equal(entries('received 2000 from Ravi').items[0].kind, 'income');
  assert.equal(entries('received 2000 from Ravi').items[0].item, 'Ravi');
  assert.equal(entries('+500 refund amazon').items[0].category, 'Refund');
  assert.equal(entries('credit 1500').items[0].kind, 'income');
  // A credit card is spending, not money received
  assert.equal(entries('dress 1800 credit card').items[0].kind, 'expense');
  assert.equal(entries('dress 1800 credit card').items[0].category, 'Shopping');
  assert.equal(entries('dress 1800 credit card').payment, 'card');
});

test('dates: yesterday and dd/mm', () => {
  assert.equal(entries('yesterday petrol 500').date, '2026-11-15');
  assert.equal(entries('yesterday petrol 500').items[0].item, 'petrol');
  assert.equal(entries('12/11 medicine 340').date, '2026-11-12');
  assert.equal(entries('28/12 cake 400').date, '2025-12-28'); // a future date typed means last year
});

test('a pasted supermarket bill becomes items, with tax and total handled', () => {
  const bill = `SARAVANA STORES
GSTIN 33AAACS1234F1Z5
Bill No: 4521  Date: 16/11/2026
Item            Qty   Rate   Amount
Ponni Rice 5kg   1    320    320.00
Sunflower Oil 1L 2    145    290.00
Toor Dal 1kg     1    168    168.00
Aavin Milk 500ml 4    27     108.00
Colgate 100g     1    55     55.00
Sub Total                    941.00
CGST 2.5%                    11.75
SGST 2.5%                    11.75
Discount                     -20.00
Grand Total                  944.50
Thank you visit again`;
  const r = entries(bill);
  assert.equal(r.merchant, 'SARAVANA STORES');
  assert.equal(r.billTotal, 944.5);
  assert.deepEqual(r.items.map((i) => [i.item, i.amount, i.category]), [
    ['Ponni Rice 5kg', 300, 'Groceries'], // biggest item takes the discount
    ['Sunflower Oil 1L', 290, 'Groceries'],
    ['Toor Dal 1kg', 168, 'Groceries'],
    ['Aavin Milk 500ml', 108, 'Groceries'],
    ['Colgate 100g', 55, 'Groceries'],
    ['Tax & charges', 23.5, 'Groceries'],
  ]);
  const sum = r.items.reduce((s, i) => s + i.amount, 0);
  assert.equal(Math.round(sum * 100) / 100, 944.5);
});

test('tax percentages and prices are not mistaken for dates', () => {
  assert.equal(entries('Saravana Stores\nRice 5kg 1 320 320\nOil 1L 2 145 290\nCGST 2.5% 9.45\nSGST 2.5% 9.45\nGrand Total 638.90').date, '2026-11-16');
  assert.equal(entries('juice 2.50').date, '2026-11-16');
  assert.equal(entries('12.11.2026 medicine 340').date, '2026-11-12');
  assert.equal(entries('12-11-26 medicine 340').date, '2026-11-12');
});

test('a restaurant bill: shop name places unknown dishes in Food', () => {
  const r = entries(`Hotel Annapoorna
Ghee Roast   2  180
Filter Coffee 2 60
Mini Meals  1  150
Service charge 20
Total 410`);
  assert.equal(r.merchant, 'Hotel Annapoorna');
  assert.deepEqual(r.items.map((i) => [i.item, i.amount, i.category]), [
    ['Ghee Roast', 180, 'Food'], ['Filter Coffee', 60, 'Food'], ['Mini Meals', 150, 'Food'], ['Tax & charges', 20, 'Food'],
  ]);
});

test('Tamil and Tanglish words', () => {
  assert.equal(entries('டீ 15').items[0].category, 'Food');
  assert.equal(entries('பால் 30').items[0].category, 'Groceries');
  assert.equal(entries('சம்பளம் 30000').items[0].kind, 'income');
  assert.equal(entries('நேற்று பெட்ரோல் 400').date, '2026-11-15');
});

test('summary questions, undo and help', () => {
  assert.deepEqual(parseMessage('this month', NOW), { type: 'summary', period: 'month', category: null });
  assert.deepEqual(parseMessage('how much food today', NOW), { type: 'summary', period: 'today', category: 'Food' });
  assert.deepEqual(parseMessage('last month report', NOW), { type: 'summary', period: 'last_month', category: null });
  assert.deepEqual(parseMessage('spent this week', NOW), { type: 'summary', period: 'week', category: null });
  assert.deepEqual(parseMessage('இந்த மாதம் செலவு', NOW), { type: 'summary', period: 'month', category: null });
  assert.equal(parseMessage('undo', NOW).type, 'undo');
  assert.equal(parseMessage('help', NOW).type, 'help');
  assert.equal(parseMessage('asdf', NOW).type, 'unknown');
  assert.equal(parseMessage('', NOW).type, 'unknown');
});

test('quantities and times are not taken as amounts', () => {
  assert.deepEqual(entries('rice 5kg 320').items[0], { item: 'rice 5kg', amount: 320, kind: 'expense', category: 'Groceries' });
  assert.equal(entries('milk 2 x 27 = 54').items[0].amount, 54);
});

test('bank and UPI SMS: the rupee amount, not account or reference numbers', () => {
  const a = entries('Rs.250.00 debited from A/c XX1234 on 15-11-26 to VPA swiggy@icici. UPI Ref 631245789012. Not you? Call 18001234');
  assert.deepEqual(a.items[0], { item: 'swiggy', amount: 250, kind: 'expense', category: 'Food' });
  assert.equal(a.date, '2026-11-15');
  assert.equal(a.payment, 'upi');
  const b = entries('Your A/c XX5678 is credited with INR 45,000.00 on 01-Nov-26 by NEFT from ACME PVT LTD. Avl Bal INR 52,340.10');
  assert.deepEqual(b.items[0], { item: 'ACME PVT LTD', amount: 45000, kind: 'income', category: 'Other income' });
  assert.equal(b.date, '2026-11-01');
  assert.equal(b.payment, 'bank');
  const c = entries('You have spent Rs 1,499 on your HDFC Credit Card XX9012 at AMAZON on 14/11/2026');
  assert.equal(c.items[0].amount, 1499);
  assert.equal(c.items[0].kind, 'expense');
  assert.equal(c.items[0].category, 'Shopping');
  assert.equal(c.payment, 'card');
});

test('period ranges in India time', () => {
  assert.deepEqual(periodRange('month', NOW), { from: '2026-11-01', to: '2026-11-16', label: 'This month' });
  assert.deepEqual(periodRange('last_month', NOW), { from: '2026-10-01', to: '2026-10-31', label: 'Last month' });
  assert.deepEqual(periodRange('week', NOW), { from: '2026-11-10', to: '2026-11-16', label: 'Last 7 days' });
  assert.equal(periodRange('last_month', new Date('2027-01-05T10:00:00Z')).from, '2026-12-01');
  // 11 pm UTC is already the next day in India
  assert.equal(istDate(new Date('2026-11-16T20:00:00Z')), '2026-11-17');
});
