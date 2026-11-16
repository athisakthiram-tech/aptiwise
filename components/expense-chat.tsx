'use client';

import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';
import { BriefcaseBusiness, Camera, Check, LogOut, Menu, Pencil, SendHorizontal, Trash2, X } from 'lucide-react';
import { BrandMark } from '@/components/brand-mark';
import { logout } from '@/app/actions/auth';
import { CATEGORIES, kindOfCategory, type Category } from '@/lib/expenses/categories';
import type { SavedBill, SavedEntry, Summary } from '@/lib/expenses/chat';

export type ChatMessage = {
  id: number | string;
  role: 'user' | 'bot';
  body: string;
  created_at: string;
  bill: SavedBill | null;
  summary: Summary | null;
  removed?: boolean;
  pending?: boolean;
};
type Month = { spent: number; received: number };
type Api = { error?: string; month: Month; entry: SavedEntry; user: Partial<ChatMessage> | null; bot: ChatMessage; removedBillId: string | null };
async function readApi(res: Response | null): Promise<Partial<Api>> {
  if (!res) return {};
  return ((await res.json().catch(() => ({}))) as Partial<Api>) || {};
}

const QUICK = ['Today', 'This month', 'Last month', 'Undo', 'Help'];
const EXAMPLES = ['tea 20', 'petrol 500 card', 'salary 45000 credited'];

function inr(n: number) {
  const v = Math.round(n * 100) / 100;
  return '₹' + v.toLocaleString('en-IN', { minimumFractionDigits: v % 1 ? 2 : 0, maximumFractionDigits: 2 });
}
function shortDate(iso: string) {
  const d = new Date(iso + 'T00:00:00');
  return d.toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });
}

/** Shrink a bill photo on the phone before upload (faster on mobile data, fits the size limit). */
async function shrinkPhoto(file: File): Promise<Blob> {
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const im = new Image();
      im.onload = () => resolve(im);
      im.onerror = reject;
      im.src = url;
    });
    const scale = Math.min(1, 1600 / Math.max(img.naturalWidth, img.naturalHeight));
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(img.naturalWidth * scale);
    canvas.height = Math.round(img.naturalHeight * scale);
    canvas.getContext('2d')?.drawImage(img, 0, 0, canvas.width, canvas.height);
    return await new Promise<Blob>((resolve, reject) => canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('photo'))), 'image/jpeg', 0.82));
  } finally {
    URL.revokeObjectURL(url);
  }
}

export function ExpenseChat({ initialMessages, initialMonth, monthLabel, name }: { initialMessages: ChatMessage[]; initialMonth: Month; monthLabel: string; name: string }) {
  const [messages, setMessages] = useState<ChatMessage[]>(initialMessages);
  const [month, setMonth] = useState<Month>(initialMonth);
  const [text, setText] = useState('');
  const [photo, setPhoto] = useState<{ file: File; preview: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [menuOpen, setMenuOpen] = useState(false);
  const endRef = useRef<HTMLDivElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const boxRef = useRef<HTMLTextAreaElement>(null);
  const seq = useRef(0);

  useEffect(() => { endRef.current?.scrollIntoView({ block: 'end' }); }, [messages.length, busy]);
  useEffect(() => {
    const box = boxRef.current;
    if (!box) return;
    box.style.height = 'auto';
    box.style.height = Math.min(box.scrollHeight, 160) + 'px';
  }, [text]);

  function patchBill(billId: string, change: (bill: SavedBill) => SavedBill | null) {
    setMessages((list) => list.map((m) => {
      if (!m.bill || m.bill.id !== billId) return m;
      const next = change(m.bill);
      return next ? { ...m, bill: next } : { ...m, bill: null, removed: true };
    }));
  }

  async function send(raw?: string) {
    const value = (raw ?? text).trim();
    if (busy || (!value && !photo)) return;
    setError('');
    setBusy(true);
    seq.current += 1;
    const tempId = 'tmp-' + seq.current;
    const shown = photo ? (value ? `📷 Bill photo: ${value}` : '📷 Bill photo') : value;
    setMessages((list) => [...list, { id: tempId, role: 'user', body: shown, created_at: new Date().toISOString(), bill: null, summary: null, pending: true }]);
    const sending = photo;
    if (raw === undefined) setText('');
    setPhoto(null);
    try {
      let res: Response;
      if (sending) {
        const form = new FormData();
        form.set('text', value);
        form.set('photo', await shrinkPhoto(sending.file), 'bill.jpg');
        res = await fetch('/api/expenses/chat', { method: 'POST', body: form, credentials: 'same-origin' });
      } else {
        res = await fetch('/api/expenses/chat', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ text: value }), credentials: 'same-origin' });
      }
      if (res.status === 401) { window.location.assign('/login?next=/expenses'); return; }
      const data = await readApi(res);
      if (!res.ok || !data.bot || !data.month) throw new Error(data.error || 'Could not send.');
      const bot = data.bot, monthNow = data.month;
      setMessages((list) => {
        let out = list.map((m) => (m.id === tempId ? { ...m, ...data.user, pending: false, bill: null, summary: null } : m));
        if (data.removedBillId) out = out.map((m) => (m.bill?.id === data.removedBillId ? { ...m, bill: null, removed: true } : m));
        return [...out, { ...bot, role: 'bot' }];
      });
      setMonth(monthNow);
    } catch (e) {
      setMessages((list) => list.filter((m) => m.id !== tempId));
      if (raw === undefined) setText(value);
      setError(e instanceof Error && e.message !== 'Failed to fetch' ? e.message : 'No internet? Your message was not sent. Try again.');
    } finally {
      setBusy(false);
      if (sending) URL.revokeObjectURL(sending.preview);
    }
  }

  async function updateEntry(billId: string, entry: SavedEntry, patch: Partial<Pick<SavedEntry, 'category' | 'item' | 'amount'>>) {
    const before = entry;
    patchBill(billId, (b) => ({ ...b, entries: b.entries.map((e) => (e.id === entry.id ? { ...e, ...patch, kind: patch.category ? kindOfCategory(patch.category) : e.kind } : e)) }));
    const res = await fetch(`/api/expenses/entries/${entry.id}`, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(patch), credentials: 'same-origin' }).catch(() => null);
    const data = await readApi(res);
    if (!res || !res.ok || !data.entry || !data.month) {
      patchBill(billId, (b) => ({ ...b, entries: b.entries.map((e) => (e.id === entry.id ? before : e)) }));
      setError(data.error || 'Could not save the change.');
      return;
    }
    const saved = data.entry;
    patchBill(billId, (b) => ({ ...b, entries: b.entries.map((e) => (e.id === entry.id ? saved : e)) }));
    setMonth(data.month);
  }

  async function deleteEntry(billId: string, entry: SavedEntry) {
    const res = await fetch(`/api/expenses/entries/${entry.id}`, { method: 'DELETE', credentials: 'same-origin' }).catch(() => null);
    const data = await readApi(res);
    if (!res || !res.ok || !data.month) { setError(data.error || 'Could not remove it.'); return; }
    patchBill(billId, (b) => {
      const entries = b.entries.filter((e) => e.id !== entry.id);
      return entries.length ? { ...b, entries } : null;
    });
    setMonth(data.month);
  }

  async function deleteBill(billId: string) {
    const res = await fetch(`/api/expenses/bills/${billId}`, { method: 'DELETE', credentials: 'same-origin' }).catch(() => null);
    const data = await readApi(res);
    if (!res || !res.ok || !data.month) { setError(data.error || 'Could not remove it.'); return; }
    patchBill(billId, () => null);
    setMonth(data.month);
  }

  const balance = month.received - month.spent;
  return (
    <div className="flex h-dvh flex-col bg-slate-100">
      <header className="z-10 border-b border-slate-200 bg-white">
        <div className="mx-auto flex h-14 max-w-2xl items-center justify-between gap-3 px-4">
          <div className="flex min-w-0 items-center gap-2.5">
            <BrandMark />
            <div className="min-w-0">
              <p className="truncate text-[15px] font-semibold leading-tight text-slate-950">Expenses</p>
              <p className="truncate text-xs text-slate-500">{name ? `${name}'s money chat` : 'Your money chat'}</p>
            </div>
          </div>
          <div className="relative">
            <button type="button" aria-label="Menu" aria-expanded={menuOpen} onClick={() => setMenuOpen((o) => !o)} className="grid size-11 place-items-center rounded-xl text-slate-600 hover:bg-slate-100">
              <Menu className="size-5" />
            </button>
            {menuOpen ? (
              <div className="absolute right-0 top-12 w-60 rounded-2xl border border-slate-200 bg-white p-1.5 shadow-xl">
                <Link href="/dashboard" className="flex h-11 items-center gap-3 rounded-xl px-3 text-sm font-medium text-slate-700 hover:bg-slate-50">
                  <BriefcaseBusiness className="size-4 text-teal-700" /> Insurance agent app
                </Link>
                <form action={logout}>
                  <button type="submit" className="flex h-11 w-full items-center gap-3 rounded-xl px-3 text-sm font-medium text-slate-700 hover:bg-slate-50">
                    <LogOut className="size-4 text-slate-500" /> Log out
                  </button>
                </form>
              </div>
            ) : null}
          </div>
        </div>
        <div className="mx-auto grid max-w-2xl grid-cols-3 gap-2 px-4 pb-3 text-center">
          <div className="rounded-xl bg-rose-50 px-2 py-2"><p className="text-[11px] font-medium text-rose-700">Spent · {monthLabel}</p><p className="text-base font-semibold text-rose-800">{inr(month.spent)}</p></div>
          <div className="rounded-xl bg-emerald-50 px-2 py-2"><p className="text-[11px] font-medium text-emerald-700">Received</p><p className="text-base font-semibold text-emerald-800">{inr(month.received)}</p></div>
          <div className="rounded-xl bg-slate-100 px-2 py-2"><p className="text-[11px] font-medium text-slate-600">Balance</p><p className={`text-base font-semibold ${balance < 0 ? 'text-rose-800' : 'text-slate-900'}`}>{balance < 0 ? '-' : ''}{inr(Math.abs(balance))}</p></div>
        </div>
      </header>

      <main className="flex-1 overflow-y-auto" aria-live="polite">
        <div className="mx-auto flex max-w-2xl flex-col gap-3 px-3 py-4">
          {messages.length === 0 ? (
            <BotBubble>
              <p className="font-semibold text-slate-900">Hi{name ? ` ${name.split(' ')[0]}` : ''}! Send me what you spend, like a message.</p>
              <p className="mt-2 text-slate-600">Type it, paste a whole bill or a bank/UPI SMS, or tap the camera to send a bill photo. I split it into items and sort them for you.</p>
              <div className="mt-3 flex flex-wrap gap-2">
                {EXAMPLES.map((ex) => (
                  <button key={ex} type="button" onClick={() => { setText(ex); boxRef.current?.focus(); }} className="rounded-full border border-teal-200 bg-teal-50 px-3 py-1.5 text-sm font-medium text-teal-800">{ex}</button>
                ))}
              </div>
            </BotBubble>
          ) : null}
          {messages.map((m) => m.role === 'user' ? (
            <div key={m.id} className="flex justify-end">
              <p className={`max-w-[85%] whitespace-pre-wrap break-words rounded-2xl rounded-br-md bg-teal-700 px-3.5 py-2.5 text-[15px] leading-snug text-white ${m.pending ? 'opacity-70' : ''}`}>{m.body}</p>
            </div>
          ) : (
            <BotBubble key={m.id}>
              <p className="whitespace-pre-wrap break-words text-[15px] leading-snug text-slate-800">{m.body}</p>
              {m.bill ? <BillCard bill={m.bill} onUpdate={updateEntry} onDelete={deleteEntry} onDeleteBill={deleteBill} /> : null}
              {m.removed ? <p className="mt-2 text-xs font-medium text-slate-400">Removed</p> : null}
              {m.summary ? <SummaryCard summary={m.summary} /> : null}
            </BotBubble>
          ))}
          {busy ? (
            <BotBubble><p className="flex items-center gap-2 text-sm text-slate-500"><span className="inline-flex gap-1"><span className="size-1.5 animate-bounce rounded-full bg-slate-400" /><span className="size-1.5 animate-bounce rounded-full bg-slate-400 [animation-delay:120ms]" /><span className="size-1.5 animate-bounce rounded-full bg-slate-400 [animation-delay:240ms]" /></span>{photo || messages[messages.length - 1]?.body.startsWith('📷') ? 'Reading your bill…' : 'Saving…'}</p></BotBubble>
          ) : null}
          <div ref={endRef} />
        </div>
      </main>

      <footer className="border-t border-slate-200 bg-white pb-[env(safe-area-inset-bottom)]">
        <div className="mx-auto max-w-2xl px-3 pt-2">
          {error ? <p role="alert" className="mb-2 rounded-xl bg-rose-50 px-3 py-2 text-sm text-rose-700">{error}</p> : null}
          <div className="-mx-1 mb-2 flex gap-2 overflow-x-auto px-1 pb-1">
            {QUICK.map((q) => (
              <button key={q} type="button" disabled={busy} onClick={() => send(q)} className="shrink-0 rounded-full border border-slate-200 bg-slate-50 px-3.5 py-1.5 text-sm font-medium text-slate-700 disabled:opacity-50">{q}</button>
            ))}
          </div>
          {photo ? (
            <div className="mb-2 flex items-center gap-3 rounded-xl bg-slate-50 p-2">
              {/* oxlint-disable-next-line next/no-img-element -- local preview of a photo picked on the phone */}
              <img src={photo.preview} alt="Bill to send" className="size-14 rounded-lg object-cover" />
              <p className="flex-1 text-sm text-slate-600">Bill photo ready. Add a note or tap send.</p>
              <button type="button" aria-label="Remove photo" onClick={() => { URL.revokeObjectURL(photo.preview); setPhoto(null); }} className="grid size-10 place-items-center rounded-lg text-slate-500 hover:bg-slate-200"><X className="size-4" /></button>
            </div>
          ) : null}
          <form className="flex items-end gap-2 pb-3" onSubmit={(e) => { e.preventDefault(); void send(); }}>
            <input ref={fileRef} type="file" accept="image/jpeg,image/png,image/webp" className="hidden" onChange={(e) => {
              const f = e.target.files?.[0];
              e.target.value = '';
              if (!f) return;
              if (photo) URL.revokeObjectURL(photo.preview);
              setPhoto({ file: f, preview: URL.createObjectURL(f) });
            }} />
            <button type="button" aria-label="Send a bill photo" onClick={() => fileRef.current?.click()} disabled={busy} className="grid size-12 shrink-0 place-items-center rounded-2xl bg-slate-100 text-slate-700 disabled:opacity-50">
              <Camera className="size-5" />
            </button>
            <label className="sr-only" htmlFor="expense-message">Message</label>
            <textarea
              id="expense-message"
              ref={boxRef}
              rows={1}
              value={text}
              onChange={(e) => setText(e.target.value)}
              onKeyDown={(e) => { if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) { e.preventDefault(); void send(); } }}
              placeholder="tea 20, or paste a bill"
              className="min-h-12 flex-1 resize-none rounded-2xl border border-slate-200 bg-slate-50 px-4 py-3 text-[16px] leading-snug text-slate-900 outline-none focus:border-teal-600 focus:bg-white"
            />
            <button type="submit" aria-label="Send" disabled={busy || (!text.trim() && !photo)} className="grid size-12 shrink-0 place-items-center rounded-2xl bg-teal-700 text-white disabled:bg-slate-300">
              <SendHorizontal className="size-5" />
            </button>
          </form>
        </div>
      </footer>
    </div>
  );
}

function BotBubble({ children }: { children: React.ReactNode }) {
  return <div className="flex justify-start"><div className="w-full max-w-[92%] rounded-2xl rounded-bl-md border border-slate-200 bg-white px-3.5 py-3 shadow-sm">{children}</div></div>;
}

function BillCard({ bill, onUpdate, onDelete, onDeleteBill }: {
  bill: SavedBill;
  onUpdate: (billId: string, e: SavedEntry, patch: Partial<Pick<SavedEntry, 'category' | 'item' | 'amount'>>) => void;
  onDelete: (billId: string, e: SavedEntry) => void;
  onDeleteBill: (billId: string) => void;
}) {
  const [editing, setEditing] = useState<string | null>(null);
  const spent = bill.entries.filter((e) => e.kind === 'expense').reduce((s, e) => s + e.amount, 0);
  const received = bill.entries.filter((e) => e.kind === 'income').reduce((s, e) => s + e.amount, 0);
  return (
    <div className="mt-2.5 overflow-hidden rounded-xl border border-slate-200">
      <div className="flex items-center justify-between gap-2 bg-slate-50 px-3 py-2 text-xs text-slate-500">
        <span className="truncate font-medium text-slate-700">{bill.merchant || (bill.source === 'photo' ? 'Bill photo' : bill.source === 'sms' ? 'From SMS' : 'Entry')}</span>
        <span className="shrink-0">{shortDate(bill.bill_date)}{bill.payment ? ` · ${bill.payment.toUpperCase()}` : ''}</span>
      </div>
      <ul className="divide-y divide-slate-100">
        {bill.entries.map((e) => editing === e.id ? (
          <EditRow key={e.id} entry={e} onCancel={() => setEditing(null)} onSave={(patch) => { setEditing(null); onUpdate(bill.id, e, patch); }} />
        ) : (
          <li key={e.id} className="flex items-center gap-2 px-3 py-2">
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-medium text-slate-900">{e.item}</p>
              <label className="sr-only" htmlFor={`cat-${e.id}`}>Category for {e.item}</label>
              <select id={`cat-${e.id}`} value={e.category} onChange={(ev) => onUpdate(bill.id, e, { category: ev.target.value as Category })} className={`mt-1 max-w-full rounded-full border-0 py-0.5 pl-2.5 pr-7 text-xs font-medium ${e.kind === 'income' ? 'bg-emerald-50 text-emerald-800' : 'bg-teal-50 text-teal-800'}`}>
                {CATEGORIES.map((c) => <option key={c} value={c}>{c}</option>)}
              </select>
            </div>
            <p className={`shrink-0 text-sm font-semibold ${e.kind === 'income' ? 'text-emerald-700' : 'text-slate-900'}`}>{e.kind === 'income' ? '+' : ''}{inr(e.amount)}</p>
            <button type="button" aria-label={`Edit ${e.item}`} onClick={() => setEditing(e.id)} className="grid size-9 shrink-0 place-items-center rounded-lg text-slate-400 hover:bg-slate-100 hover:text-slate-700"><Pencil className="size-4" /></button>
            <button type="button" aria-label={`Remove ${e.item}`} onClick={() => onDelete(bill.id, e)} className="grid size-9 shrink-0 place-items-center rounded-lg text-slate-400 hover:bg-rose-50 hover:text-rose-700"><Trash2 className="size-4" /></button>
          </li>
        ))}
      </ul>
      {bill.entries.length > 1 ? (
        <div className="flex items-center justify-between border-t border-slate-200 bg-slate-50 px-3 py-2 text-sm">
          <button type="button" onClick={() => onDeleteBill(bill.id)} className="text-xs font-medium text-slate-500 hover:text-rose-700">Remove all</button>
          <p className="font-semibold text-slate-900">{spent ? `Total ${inr(spent)}` : ''}{spent && received ? ' · ' : ''}{received ? `+${inr(received)}` : ''}</p>
        </div>
      ) : null}
    </div>
  );
}

function EditRow({ entry, onSave, onCancel }: { entry: SavedEntry; onSave: (p: { item: string; amount: number }) => void; onCancel: () => void }) {
  const [item, setItem] = useState(entry.item);
  const [amount, setAmount] = useState(String(entry.amount));
  const valid = item.trim() && Number(amount) > 0;
  return (
    <li className="flex items-center gap-2 bg-amber-50/60 px-3 py-2">
      <label className="sr-only" htmlFor={`item-${entry.id}`}>Item name</label>
      <input id={`item-${entry.id}`} value={item} onChange={(e) => setItem(e.target.value)} className="min-w-0 flex-1 rounded-lg border border-slate-300 bg-white px-2 py-2 text-[16px]" />
      <label className="sr-only" htmlFor={`amt-${entry.id}`}>Amount</label>
      <input id={`amt-${entry.id}`} value={amount} inputMode="decimal" onChange={(e) => setAmount(e.target.value)} className="w-24 rounded-lg border border-slate-300 bg-white px-2 py-2 text-right text-[16px]" />
      <button type="button" aria-label="Save" disabled={!valid} onClick={() => onSave({ item: item.trim(), amount: Number(amount) })} className="grid size-9 place-items-center rounded-lg bg-teal-700 text-white disabled:bg-slate-300"><Check className="size-4" /></button>
      <button type="button" aria-label="Cancel" onClick={onCancel} className="grid size-9 place-items-center rounded-lg text-slate-500 hover:bg-slate-200"><X className="size-4" /></button>
    </li>
  );
}

function SummaryCard({ summary }: { summary: Summary }) {
  const expenses = summary.categories.filter((c) => c.kind === 'expense');
  const max = Math.max(1, ...expenses.map((c) => c.amount));
  return (
    <div className="mt-2.5 rounded-xl border border-slate-200 p-3">
      <p className="text-xs font-medium text-slate-500">{summary.label}{summary.category ? ` · ${summary.category}` : ''} · {shortDate(summary.from)}{summary.from !== summary.to ? ` – ${shortDate(summary.to)}` : ''}</p>
      <div className="mt-1.5 flex gap-5">
        <div><p className="text-xs text-rose-700">Spent</p><p className="text-lg font-semibold text-slate-950">{inr(summary.spent)}</p></div>
        {summary.received ? <div><p className="text-xs text-emerald-700">Received</p><p className="text-lg font-semibold text-slate-950">{inr(summary.received)}</p></div> : null}
      </div>
      {expenses.length ? (
        <ul className="mt-3 space-y-2">
          {expenses.slice(0, 8).map((c) => (
            <li key={c.category}>
              <div className="flex justify-between text-xs"><span className="font-medium text-slate-700">{c.category}</span><span className="text-slate-600">{inr(c.amount)}</span></div>
              <div className="mt-1 h-2 rounded-full bg-slate-100"><div className="h-2 rounded-full bg-teal-600" style={{ width: `${Math.max(3, (c.amount / max) * 100)}%` }} /></div>
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}
