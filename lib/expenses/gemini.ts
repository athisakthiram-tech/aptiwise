/**
 * Reads a bill photo (or messy text the free parser could not understand) with Google Gemini.
 * Free key from aistudio.google.com, stored as the GEMINI_API_KEY Worker secret.
 * Only the extracted items are kept; the photo itself is never stored.
 */
import { CATEGORIES, guessCategory, isCategory, isIncomeText, kindOfCategory, type Category, type EntryKind } from './categories.ts';
import { istDate, type ParsedItem, type Payment } from './parse.ts';

export type ReadBill = { merchant: string | null; date: string; total: number | null; payment: Payment | null; items: ParsedItem[] };

export class GeminiError extends Error {
  code: 'quota' | 'upstream' | 'bad_response';
  constructor(code: 'quota' | 'upstream' | 'bad_response', message: string) {
    super(message);
    this.code = code;
  }
}

const PROMPT = `You read Indian shop bills, restaurant bills, receipts, UPI/bank screenshots and expense notes (English, Tamil or Tanglish).
Return JSON only.
- items: every purchased line with its FINAL line amount in rupees (after quantity x rate). Use a short clear item name in English (keep brand names).
- Put all taxes, GST, service/packing/delivery charges together as ONE item named "Tax & charges".
- If there is a discount, subtract it from the largest item so the items add up to the amount actually paid.
- Never include subtotal, total, balance, change, cash tendered or round-off lines as items.
- kind is "income" only for money received (salary credited, refund, money received); otherwise "expense".
- category: one of ${CATEGORIES.join(', ')}.
- merchant: shop / payee name if visible, else null. date: bill date as YYYY-MM-DD if visible, else null. total: amount paid if visible, else null.
- payment: cash, upi, card or bank if visible, else null.
- If the image or text is not a bill or expense at all, return an empty items list.`;

const SCHEMA = {
  type: 'OBJECT',
  properties: {
    merchant: { type: 'STRING', nullable: true },
    date: { type: 'STRING', nullable: true },
    total: { type: 'NUMBER', nullable: true },
    payment: { type: 'STRING', nullable: true, enum: ['cash', 'upi', 'card', 'bank'] },
    items: {
      type: 'ARRAY',
      items: {
        type: 'OBJECT',
        properties: {
          name: { type: 'STRING' },
          amount: { type: 'NUMBER' },
          kind: { type: 'STRING', enum: ['expense', 'income'] },
          category: { type: 'STRING', enum: [...CATEGORIES] },
        },
        required: ['name', 'amount', 'kind', 'category'],
      },
    },
  },
  required: ['items'],
};

/** Turns Gemini's JSON into safe, validated items. Exported for tests. */
export function cleanGeminiBill(raw: unknown, now: Date): ReadBill {
  const o = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const today = istDate(now);
  const items: ParsedItem[] = [];
  for (const it of Array.isArray(o.items) ? o.items.slice(0, 60) : []) {
    if (!it || typeof it !== 'object') continue;
    const r = it as Record<string, unknown>;
    const amount = Math.round(Number(r.amount) * 100) / 100;
    const name = typeof r.name === 'string' ? r.name.replace(/\s+/g, ' ').trim().slice(0, 120) : '';
    if (!name || !(amount > 0 && amount < 100_000_000)) continue;
    let kind: EntryKind = r.kind === 'income' ? 'income' : 'expense';
    let category: Category = isCategory(r.category) ? r.category : guessCategory(name, kind);
    if (kindOfCategory(category) !== kind) {
      // Kind and category disagree: the item's own words decide ("Salary" is money received)
      kind = isIncomeText(name) ? 'income' : 'expense';
      if (kindOfCategory(category) !== kind) category = guessCategory(name, kind);
    }
    items.push({ item: name, amount, kind, category });
  }
  const date = typeof o.date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(o.date) && !Number.isNaN(Date.parse(o.date)) && o.date <= today && o.date >= '2000-01-01' ? o.date : today;
  const total = Number(o.total);
  const payment = o.payment === 'cash' || o.payment === 'upi' || o.payment === 'card' || o.payment === 'bank' ? o.payment : null;
  const merchant = typeof o.merchant === 'string' && o.merchant.trim() ? o.merchant.trim().slice(0, 120) : null;
  return { merchant, date, total: total > 0 && total < 100_000_000 ? Math.round(total * 100) / 100 : null, payment, items };
}

export async function readWithGemini(
  input: { image?: { base64: string; mime: string }; text?: string },
  opts: { apiKey: string; model?: string; now?: Date; fetchImpl?: typeof fetch },
): Promise<ReadBill> {
  const model = (opts.model || 'gemini-2.5-flash').replace(/[^a-z0-9.-]/gi, '');
  const parts: unknown[] = [{ text: PROMPT + `\nToday is ${istDate(opts.now || new Date())}.` }];
  if (input.image) parts.push({ inline_data: { mime_type: input.image.mime, data: input.image.base64 } });
  if (input.text) parts.push({ text: 'Expense note:\n' + input.text.slice(0, 4000) });
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 30_000);
  let res: Response;
  try {
    res = await (opts.fetchImpl || fetch)(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-goog-api-key': opts.apiKey },
      body: JSON.stringify({
        contents: [{ role: 'user', parts }],
        generationConfig: { temperature: 0, responseMimeType: 'application/json', responseSchema: SCHEMA },
      }),
      signal: controller.signal,
    });
  } catch {
    throw new GeminiError('upstream', 'Could not reach the bill reader.');
  } finally {
    clearTimeout(timer);
  }
  if (res.status === 429) throw new GeminiError('quota', 'Daily free limit for bill photos reached.');
  if (!res.ok) throw new GeminiError('upstream', `Bill reader error ${res.status}`);
  const json = (await res.json().catch(() => null)) as { candidates?: { content?: { parts?: { text?: string }[] } }[] } | null;
  const text = json?.candidates?.[0]?.content?.parts?.map((p) => p.text || '').join('') || '';
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    throw new GeminiError('bad_response', 'The bill reader gave an unreadable answer.');
  }
  return cleanGeminiBill(parsed, opts.now || new Date());
}
