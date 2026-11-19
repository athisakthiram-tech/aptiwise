/**
 * Free, rule-based reading of what the user types or pastes into the expense chat.
 *   "tea 20"                       -> one expense
 *   "petrol 500 card yesterday"    -> expense, paid by card, dated yesterday
 *   "salary 45000 credited"        -> money received
 *   a pasted bill (many lines)     -> one item per line, totals/tax/headers handled
 *   "this month", "food today"     -> a summary question
 *   "undo"                         -> remove the last saved message
 */
import { guessCategory, isIncomeText, type Category, type EntryKind } from './categories.ts';

export type ParsedItem = { item: string; amount: number; kind: EntryKind; category: Category };
export type Period = 'today' | 'yesterday' | 'week' | 'month' | 'last_month';
export type Intent =
  | { type: 'entries'; items: ParsedItem[]; merchant: string | null; date: string; payment: Payment | null; billTotal: number | null; balanceAfter?: number | null }
  | { type: 'summary'; period: Period; category: Category | null }
  | { type: 'undo' }
  | { type: 'budget'; amount: number | null }
  | { type: 'balance'; amount: number | null; clear?: boolean }
  | { type: 'help' }
  | { type: 'unknown' };
export type Payment = 'cash' | 'upi' | 'card' | 'bank';

const MAX_AMOUNT = 99_999_999;

/** Today's date in India (YYYY-MM-DD), whatever the server's time zone. */
export function istDate(now: Date, addDays = 0) {
  return new Date(now.getTime() + 5.5 * 3600_000 + addDays * 86400_000).toISOString().slice(0, 10);
}

const SKIP = /\b(sub\s*-?total|grand\s*total|net\s*(amount|amt|total|payable)|total|amount\s*(payable|due|paid)|amt\s*payable|balance|bal\b|change|cash\s*(tendered|received)|tendered|round\s*(off|ing)|gstin|fssai|invoice|bill\s*(no|number|#)|receipt|order\s*(no|id|#)|txn|transaction\s*id|upi\s*ref|ref\s*no|phone|ph\b|mob\b|tel\b|mobile\s*no|thank|visit\s*again|qty|rate|mrp|hsn|cashier|table\s*no|token|date|time|address|items?\s*:?\s*\d+\s*$)/i;
const TOTAL = /\b(grand\s*total|net\s*(amount|amt|total|payable)|total\s*(amount|amt|payable)?|amount\s*(payable|due)|amt\s*payable|bill\s*amount|to\s*pay)\b/i;
const TAX = /\b(c\s*gst|s\s*gst|i\s*gst|gst|vat|tax|service\s*charge|packing|delivery\s*(fee|charge)|platform\s*fee|convenience\s*fee)\b/i;
const DISCOUNT = /\b(discount|disc|savings|you\s*saved|coupon|offer|less)\b/i;
const PAYMENT_WORDS: [Payment, RegExp][] = [
  ['card', /\b(credit\s*card|debit\s*card|card|cc|visa|rupay|mastercard)\b/i],
  ['upi', /\b(upi|gpay|g\s*pay|google\s*pay|phonepe|phone\s*pe|paytm|bhim)\b/i],
  ['bank', /\b(neft|imps|rtgs|bank\s*transfer|net\s*banking)\b/i],
  ['cash', /\b(cash)\b/i],
];

function cleanNumbers(text: string) {
  return text
    .replace(/[₹]/g, ' ')
    .replace(/\b(rs|inr|rupees?)\.?(?=\s|\d|$)/gi, ' ')
    .replace(/(\d),(?=\d{2,3}\b)/g, '$1') // 1,250 -> 1250 and 1,00,000 -> 100000
    .replace(/(\d),(?=\d{2,3}\b)/g, '$1')
    .replace(/(\d)\s*\/-/g, '$1')
    .replace(/([a-z\u0B80-\u0BFF)])\s*[-:=]\s*(?=\d)/gi, '$1 '); // "rice-300", "oil: 200" 
}

/** Numbers that are amounts: not followed by a unit like kg/ml/pcs, not part of a date or time */
function amountsIn(line: string): { value: number; index: number; text: string }[] {
  const out: { value: number; index: number; text: string }[] = [];
  const re = /(?<![\w./:-])(\d+(?:\.\d{1,2})?)(?![\d.]*\s*(?:kg|kgs|g|gm|gms|grams?|l|ltr|litres?|liters?|ml|pcs|pc|nos|no|pkt|pkts|packets?|x|%|am|pm|hrs?|min|km)\b)(?![\w/:-])/gi;
  let m: RegExpExecArray | null;
  while ((m = re.exec(line))) {
    const value = Number(m[1]);
    if (value > 0 && value <= MAX_AMOUNT) out.push({ value, index: m.index, text: m[0] });
  }
  return out;
}

function tidyItem(text: string) {
  return text
    .replace(/\b(credited|credit|debited|debit|received|paid|spent|for|on|to|from|by|via|using|today|yesterday|cash|upi|gpay|phonepe|paytm|card)\b/gi, ' ')
    .replace(/\b\d+(?:\.\d+)?\s*(?:kg|kgs|g|gm|gms|grams?|l|ltr|litres?|liters?|ml|pcs|pc|nos|pkt|pkts|packets?)\b/gi, (m) => m) // keep quantities
    .replace(/[|*#@=_~:;,]+/g, ' ')
    .replace(/\s+[x×]\s*\d+(\.\d+)?\s*$/i, '')
    .replace(/^[\s\-–.+]+|[\s\-–.]+$/g, '')
    .replace(/\s{2,}/g, ' ')
    .trim();
}

function findDate(text: string, now: Date): { date: string; rest: string } {
  const t = text;
  if (/\byesterday\b|நேற்று/i.test(t)) return { date: istDate(now, -1), rest: t.replace(/\byesterday\b|நேற்று/gi, ' ') };
  if (/\btoday\b|இன்று/i.test(t)) return { date: istDate(now), rest: t.replace(/\btoday\b|இன்று/gi, ' ') };
  // 12/11, 12-11-26 or 12.11.2026 (a dot needs the year, so "GST 2.5%" is not a date)
  const m = t.match(/\b(\d{1,2})[/-](\d{1,2})(?:[/-](\d{2,4}))?\b(?![%.\d])/) || t.match(/\b(\d{1,2})\.(\d{1,2})\.(\d{4})\b/);
  if (m) {
    const today = istDate(now);
    const day = +m[1], month = +m[2];
    let year = m[3] ? +m[3] : +today.slice(0, 4);
    if (year < 100) year += 2000;
    if (day >= 1 && day <= 31 && month >= 1 && month <= 12) {
      let iso = `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
      if (!m[3] && iso > today) iso = `${year - 1}${iso.slice(4)}`; // "28/12" typed in January means last year
      if (!Number.isNaN(Date.parse(iso))) return { date: iso, rest: t.replace(m[0], ' ') };
    }
  }
  return { date: istDate(now), rest: t };
}

function findPayment(text: string): Payment | null {
  for (const [p, re] of PAYMENT_WORDS) if (re.test(text)) return p;
  return null;
}

const SUMMARY_PERIODS: [Period, RegExp][] = [
  ['last_month', /\b(last|previous|prev)\s*month\b|போன\s*மாதம்|கடந்த\s*மாதம்/i],
  ['month', /\b(this\s*month|month|monthly|mtd)\b|இந்த\s*மாதம்|மாதம்/i],
  ['week', /\b(this\s*week|week|weekly|7\s*days)\b|வாரம்/i],
  ['yesterday', /\byesterday\b|நேற்று/i],
  ['today', /\b(today|todays|today's)\b|இன்று/i],
];
const SUMMARY_HINT = /\b(summary|report|total|spent|spend|spending|expenses?|how\s*much|show|list|balance|income|received)\b|செலவு|எவ்வளவு|மொத்தம்/i;

export function parseMessage(input: string, now = new Date()): Intent {
  const raw = String(input || '').slice(0, 4000).trim();
  if (!raw) return { type: 'unknown' };
  const lower = raw.toLowerCase();

  // "budget 20000", "set monthly budget to ₹25,000", "budget" (show it), "remove budget"
  const budget = lower.match(/^(?:set\s+)?(?:my\s+)?(?:monthly\s+|month\s+)?budget(?:\s+(?:is|to|=|:|of))?\s*(?:₹|rs\.?|inr)?\s*([\d,]+(?:\.\d{1,2})?)?\s*$/i);
  if (budget) return { type: 'budget', amount: budget[1] ? Number(budget[1].replace(/,/g, '')) : null };
  if (/^(remove|clear|delete|no)\s+budget$/i.test(lower)) return { type: 'budget', amount: 0 };

  // Bank balance is not an expense: "bank balance 25000", "balance 25,000", "my balance is ₹25000",
  // "i have 25000 in bank", "இருப்பு 25000". Just "balance" shows it.
  const balText = cleanNumbers(lower).replace(/\s+/g, ' ').trim();
  const bal =
    balText.match(/^(?:set\s+)?(?:my\s+)?(?:(?:bank|account|a\/c|ac|savings|opening|current|available|avl\.?)\s+)*(?:balance|bal|இருப்பு)(?:\s+(?:is|to|=|now|of|in\s+bank))*\s*(\d+(?:\.\d{1,2})?)?\s*$/i) ||
    balText.match(/^(?:i\s+have\s+|have\s+)?(\d+(?:\.\d{1,2})?)\s+(?:in|at)\s+(?:my\s+)?(?:bank|account|a\/c)$/i) ||
    balText.match(/^(?:in\s+)?bank\s+(\d+(?:\.\d{1,2})?)$/i);
  if (bal) return { type: 'balance', amount: bal[1] !== undefined ? Number(bal[1]) : null };
  if (/^(remove|clear|delete|reset)\s+(bank\s+)?balance$/i.test(lower)) return { type: 'balance', amount: null, clear: true };
  if (/^(undo|delete\s*last|remove\s*last|cancel\s*last|wrong)\b|^அழி/i.test(lower)) return { type: 'undo' };
  if (/^(help|hi|hello|hey|start|\?|how\s*to\s*use)\b|^உதவி/i.test(lower)) return { type: 'help' };

  const text = cleanNumbers(raw);
  const lines = text.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);

  // A question about spending: has a period word and no amount (e.g. "this month", "food today")
  const anyAmount = lines.some((l) => amountsIn(l).length > 0);
  if (!anyAmount || (lines.length === 1 && SUMMARY_HINT.test(lower) && !/\d/.test(lower.replace(/\b(7\s*days)\b/, '')))) {
    for (const [period, re] of SUMMARY_PERIODS) {
      if (re.test(lower)) {
        const cat = guessCategory(lower.replace(re, ' '), 'expense');
        return { type: 'summary', period, category: cat === 'Other' ? null : cat };
      }
    }
    if (SUMMARY_HINT.test(lower)) return { type: 'summary', period: 'month', category: null };
    if (!anyAmount) return { type: 'unknown' };
  }

  // A bank / UPI SMS: "Rs.250.00 debited from A/c XX1234 on 16-11-26 to VPA swiggy@icici. UPI Ref 6312..."
  if (lines.length <= 3 && SMS.test(raw) && raw.length > 35) {
    const sms = parseSms(raw, now);
    if (sms) return sms;
  }

  const { date, rest } = findDate(text, now);
  const payment = findPayment(text);
  // One line with commas ("tea 20, snacks 40") is several items
  let parts = rest.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  let oneLine = false;
  if (parts.length === 1) {
    // One line, several items: "tea 20, snacks 40" or "rice 300 oil 200 dal 150" or "20 tea 40 snacks"
    const pieces = parts[0].split(/\s*[,;]\s*|\s+and\s+|\s+&\s+/i).filter(Boolean);
    const split = pieces.flatMap((p) => splitPairs(p) || [p]);
    if (split.length > 1 && split.every((p) => amountsIn(p).length > 0)) { parts = split; oneLine = true; }
  }

  const isBill = parts.length >= 3 && !oneLine;
  const wholeIncome = parts.length === 1 && isIncomeText(text);
  const items: ParsedItem[] = [];
  let merchant: string | null = null;
  let billTotal: number | null = null;
  let tax = 0;
  let discount = 0;

  for (let i = 0; i < parts.length; i++) {
    let line = parts[i];
    if (isBill && DISCOUNT.test(line)) line = line.replace(/-\s*(\d)/g, ' $1'); // "Discount -20.00"
    const nums = amountsIn(line);
    if (!nums.length) {
      // The first wordy line of a bill is usually the shop name
      if (isBill && !merchant && i < 3 && /[a-z஀-௿]{3,}/i.test(line) && !SKIP.test(line)) merchant = tidyItem(line).slice(0, 80) || null;
      continue;
    }
    // On a bill the amount is the last number; in a typed note ("rent 12000 for 2 months") it is the largest
    const last = isBill || nums.length === 1 ? nums[nums.length - 1] : nums.reduce((m, n) => (n.value > m.value ? n : m));
    if (isBill && TOTAL.test(line) && !/sub\s*-?total/i.test(line)) { billTotal = last.value; continue; }
    if (isBill && DISCOUNT.test(line)) { discount += last.value; continue; }
    if (isBill && TAX.test(line)) { tax += last.value; continue; }
    if (isBill && SKIP.test(line)) continue;
    // Bills list "item qty rate amount": the amount is the last number on the line
    let name = line.slice(0, last.index) + ' ' + line.slice(last.index + last.text.length);
    if (isBill) name = line.slice(0, nums[0].index);
    name = tidyItem(name);
    const lineIncome = isBill ? /^\s*\+/.test(line) : wholeIncome || isIncomeText(line);
    if (!name) name = lineIncome ? 'Money received' : 'Expense';
    const kind: EntryKind = lineIncome ? 'income' : 'expense';
    items.push({ item: name.slice(0, 120), amount: last.value, kind, category: guessCategory(name + ' ' + (merchant || ''), kind) });
  }
  if (!items.length) return { type: 'unknown' };

  // Bill-level adjustments: tax and charges become one line; a discount is taken off the biggest item
  if (tax > 0) {
    const main = mainCategory(items);
    items.push({ item: 'Tax & charges', amount: round2(tax), kind: 'expense', category: main });
  }
  if (discount > 0) {
    const biggest = items.filter((x) => x.kind === 'expense').sort((a, b) => b.amount - a.amount)[0];
    if (biggest && biggest.amount > discount) biggest.amount = round2(biggest.amount - discount);
  }
  // A shop name decides the category of items the words alone could not place
  // On a bill, items the words alone could not place take the shop's category, or else the bill's main one
  if (isBill) {
    const shopCat = merchant ? guessCategory(merchant, 'expense') : 'Other';
    const fill = shopCat !== 'Other' ? shopCat : mainCategory(items.filter((x) => x.category !== 'Other'));
    if (fill !== 'Other') for (const it of items) if (it.kind === 'expense' && it.category === 'Other') it.category = fill;
  }
  return { type: 'entries', items, merchant, date, payment, billTotal };
}

const FILLER = /^(for|and|x|at|to|on|of|per|each|with|from|in|by|the|a)$/i;

/** "rice 300 oil 200 dal 150" -> ["rice 300", "oil 200", "dal 150"]; "20 tea 40 snacks" too. Null when it is one item. */
function splitPairs(line: string): string[] | null {
  const nums = amountsIn(line);
  if (nums.length < 2) return null;
  const hasWords = (t: string) => /[a-z\u0B80-\u0BFF]{2,}/i.test(t);
  const out: string[] = [];
  if (hasWords(line.slice(0, nums[0].index))) {
    // name then amount, repeated; nothing but payment/date words may follow the last amount
    let from = 0;
    for (const n of nums) {
      const name = line.slice(from, n.index).trim();
      if (!hasWords(name) || FILLER.test(tidyItem(name))) return null;
      out.push(`${name} ${n.text}`);
      from = n.index + n.text.length;
    }
    if (tidyItem(line.slice(from))) return null;
  } else {
    // amount then name, repeated
    if (line.slice(0, nums[0].index).trim()) return null;
    for (let k = 0; k < nums.length; k++) {
      const name = line.slice(nums[k].index + nums[k].text.length, k + 1 < nums.length ? nums[k + 1].index : line.length).trim();
      if (!hasWords(name) || FILLER.test(tidyItem(name))) return null;
      out.push(`${name} ${nums[k].text}`);
    }
  }
  return out;
}

const SMS = /\b(debited|credited|spent|paid|sent|received|withdrawn|txn|transaction)\b/i;

function parseSms(raw: string, now: Date): Intent | null {
  const money = raw.match(/(?:₹|\brs\.?|\binr)\s*([\d,]+(?:\.\d{1,2})?)/i);
  if (!money) return null;
  const amount = Number(money[1].replace(/,/g, ''));
  if (!(amount > 0 && amount <= MAX_AMOUNT)) return null;
  const debit = /\b(debited|spent|paid|sent|withdrawn|purchase)\b/i.test(raw);
  const kind: EntryKind = !debit && /\b(credited|received|refund|deposited)\b/i.test(raw) ? 'income' : 'expense';
  // Who it was paid to / received from
  let item = '';
  for (const who of raw.matchAll(/\b(?:to|at|towards|from|by|for)\s+(?:vpa\s+|merchant\s+|a\/c\s+)?([a-z0-9@._&' -]{2,40}?)(?=\s+(?:on|ref|upi|via|using|avl|avail|bal|is|has|was|info|dt|date|from|to|by|at)\b|[.,;(]|$)/gi)) {
    const name = who[1].replace(/@.*$/, '').replace(/[._-]+/g, ' ').trim();
    if (/^(your|a\/?c|ac|account|xx|x+\d|neft|imps|rtgs|upi)\b/i.test(name) || /\d{4,}/.test(name)) continue;
    item = name; break;
  }
  if (!item) item = kind === 'income' ? 'Money received' : 'Payment';
  const dm = raw.match(/\b(\d{1,2})[-/.](\d{1,2}|jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*[-/.](\d{2,4})\b/i);
  let date = istDate(now);
  if (dm) {
    const months = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
    const mo = /\d/.test(dm[2]) ? +dm[2] : months.indexOf(dm[2].toLowerCase().slice(0, 3)) + 1;
    let yr = +dm[3]; if (yr < 100) yr += 2000;
    const iso = `${yr}-${String(mo).padStart(2, '0')}-${String(+dm[1]).padStart(2, '0')}`;
    if (mo >= 1 && mo <= 12 && !Number.isNaN(Date.parse(iso)) && iso <= istDate(now)) date = iso;
  }
  const payment: Payment | null = /\b(upi|vpa)\b/i.test(raw) ? 'upi' : /\bcard\b/i.test(raw) ? 'card' : /\b(neft|imps|rtgs)\b/i.test(raw) ? 'bank' : null;
  const category = guessCategory(item + ' ' + raw.replace(/credit\s*card/gi, ''), kind);
  // "Avl Bal INR 52,340.10": the bank's own balance after this transaction
  const avl = raw.match(/\b(?:avl|avail(?:able)?|a\/c|clear|total|closing)?\.?\s*bal(?:ance)?\b[^\d₹]{0,20}?(?:₹|rs\.?|inr)?\s*(-?[\d,]+(?:\.\d{1,2})?)/i);
  const balanceAfter = avl ? Number(avl[1].replace(/,/g, '')) : null;
  return { type: 'entries', items: [{ item: item.slice(0, 120), amount, kind, category }], merchant: null, date, payment, billTotal: null, balanceAfter: balanceAfter !== null && Number.isFinite(balanceAfter) && Math.abs(balanceAfter) < 1e10 ? balanceAfter : null };
}

export function mainCategory(items: ParsedItem[]): Category {
  const sums = new Map<Category, number>();
  for (const it of items) if (it.kind === 'expense') sums.set(it.category, (sums.get(it.category) || 0) + it.amount);
  let best: Category = 'Other', max = -1;
  for (const [c, v] of sums) if (v > max) { best = c; max = v; }
  return best;
}

export function round2(n: number) {
  return Math.round(n * 100) / 100;
}

/** Start and end dates (inclusive, YYYY-MM-DD, India time) for a summary period. */
export function periodRange(period: Period, now = new Date()): { from: string; to: string; label: string } {
  const today = istDate(now);
  const [y, m] = today.split('-').map(Number);
  if (period === 'today') return { from: today, to: today, label: 'Today' };
  if (period === 'yesterday') { const d = istDate(now, -1); return { from: d, to: d, label: 'Yesterday' }; }
  if (period === 'week') return { from: istDate(now, -6), to: today, label: 'Last 7 days' };
  if (period === 'last_month') {
    const py = m === 1 ? y - 1 : y, pm = m === 1 ? 12 : m - 1;
    const end = new Date(Date.UTC(py, pm, 0)).toISOString().slice(0, 10);
    return { from: `${py}-${String(pm).padStart(2, '0')}-01`, to: end, label: 'Last month' };
  }
  return { from: `${y}-${String(m).padStart(2, '0')}-01`, to: today, label: 'This month' };
}
