'use client';

import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';
import { ArrowUp, BriefcaseBusiness, Camera, Check, Flame, Landmark, LogOut, Pencil, Target, Trash2, X } from 'lucide-react';
import { BrandMark } from '@/components/brand-mark';
import { logout } from '@/app/actions/auth';
import { CATEGORIES, kindOfCategory, type Category } from '@/lib/expenses/categories';
import { CATEGORY_STYLE } from '@/lib/expenses/category-style';
import type { SavedBill, SavedEntry, Summary } from '@/lib/expenses/chat';
import { safeToSpend, type Stats } from '@/lib/expenses/insights';

export type ChatMessage = {
  id: number | string;
  role: 'user' | 'bot';
  body: string;
  created_at: string;
  bill: SavedBill | null;
  summary: Summary | null;
  removed?: boolean;
  pending?: boolean;
  fresh?: boolean;
};
type Month = { spent: number; received: number };
type Api = { error?: string; month: Month; stats: Stats; entry: SavedEntry; user: Partial<ChatMessage> | null; bot: ChatMessage; removedBillId: string | null };
async function readApi(res: Response | null): Promise<Partial<Api>> {
  if (!res) return {};
  return ((await res.json().catch(() => ({}))) as Partial<Api>) || {};
}

const QUESTIONS = ['Today', 'This month', 'Balance', 'Undo'];
const EXAMPLES: [string, string][] = [
  ['bank balance 25000', 'Set your bank balance'],
  ['tea 20', 'Log an expense'],
  ['rice 300 oil 200 dal 150', 'Several items at once'],
  ['salary 45000 credited', 'Money received'],
  ['budget 20000', 'Monthly budget'],
];

function inr(n: number) {
  const v = Math.round(Math.abs(n) * 100) / 100;
  return (n < 0 ? '-' : '') + '₹' + v.toLocaleString('en-IN', { minimumFractionDigits: v % 1 ? 2 : 0, maximumFractionDigits: 2 });
}
function shortDate(iso: string) {
  return new Date(iso.length === 10 ? iso + 'T00:00:00' : iso).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', timeZone: 'Asia/Kolkata' });
}
function buzz(ms: number | number[]) {
  try { navigator.vibrate?.(ms); } catch { /* not supported */ }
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

export function ExpenseChat({ initialMessages, initialStats, monthLabel, name }: { initialMessages: ChatMessage[]; initialStats: Stats; monthLabel: string; name: string }) {
  const [messages, setMessages] = useState<ChatMessage[]>(initialMessages);
  const [stats, setStats] = useState<Stats>(initialStats);
  const [text, setText] = useState('');
  const [photo, setPhoto] = useState<{ file: File; preview: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [menuOpen, setMenuOpen] = useState(false);
  const [toast, setToast] = useState('');
  const endRef = useRef<HTMLDivElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const boxRef = useRef<HTMLTextAreaElement>(null);
  const seq = useRef(0);
  const first = name.split(' ')[0];

  useEffect(() => { endRef.current?.scrollIntoView({ block: 'end', behavior: 'smooth' }); }, [messages.length, busy]);
  useEffect(() => {
    const box = boxRef.current;
    if (!box) return;
    box.style.height = 'auto';
    box.style.height = Math.min(box.scrollHeight, 160) + 'px';
  }, [text]);
  useEffect(() => {
    if (!toast) return;
    const t = window.setTimeout(() => setToast(''), 2600);
    return () => window.clearTimeout(t);
  }, [toast]);

  function applyTotals(data: Partial<Api>) {
    if (data.stats) setStats(data.stats);
    else if (data.month) {
      const m = data.month;
      setStats((s) => ({ ...s, spent: m.spent, received: m.received, ...safeToSpend(s.budget, m.spent, new Date()) }));
    }
  }

  function patchBill(billId: string, change: (bill: SavedBill) => SavedBill | null) {
    setMessages((list) => list.map((m) => {
      if (!m.bill || m.bill.id !== billId) return m;
      const next = change(m.bill);
      return next ? { ...m, bill: next } : { ...m, bill: null, removed: true };
    }));
  }

  function prefill(value: string) {
    setText(value);
    setMenuOpen(false);
    window.requestAnimationFrame(() => { boxRef.current?.focus(); boxRef.current?.setSelectionRange(value.length, value.length); });
  }

  async function send(raw?: string) {
    const value = (raw ?? text).trim();
    if (busy || (!value && !photo)) return;
    setError('');
    setBusy(true);
    seq.current += 1;
    const tempId = 'tmp-' + seq.current;
    const shown = photo ? (value ? `📷 Bill photo: ${value}` : '📷 Bill photo') : value;
    setMessages((list) => [...list, { id: tempId, role: 'user', body: shown, created_at: new Date().toISOString(), bill: null, summary: null, pending: true, fresh: true }]);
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
      if (!res.ok || !data.bot) throw new Error(data.error || 'Could not send.');
      const bot = data.bot;
      setMessages((list) => {
        let out = list.map((m) => (m.id === tempId ? { ...m, ...data.user, pending: false, bill: null, summary: null } : m));
        if (data.removedBillId) out = out.map((m) => (m.bill?.id === data.removedBillId ? { ...m, bill: null, removed: true } : m));
        return [...out, { ...bot, role: 'bot', fresh: true }];
      });
      const before = stats.streak;
      applyTotals(data);
      if (bot.bill) buzz(10);
      if (bot.bill && data.stats && data.stats.streak > before && /🔥/.test(bot.body)) { setToast(`${data.stats.streak}-day streak. Nice.`); buzz([15, 50, 15]); }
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
    if (!res || !res.ok || !data.entry) {
      patchBill(billId, (b) => ({ ...b, entries: b.entries.map((e) => (e.id === entry.id ? before : e)) }));
      setError(data.error || 'Could not save the change.');
      return;
    }
    const saved = data.entry;
    patchBill(billId, (b) => ({ ...b, entries: b.entries.map((e) => (e.id === entry.id ? saved : e)) }));
    applyTotals(data);
  }

  async function deleteEntry(billId: string, entry: SavedEntry) {
    const res = await fetch(`/api/expenses/entries/${entry.id}`, { method: 'DELETE', credentials: 'same-origin' }).catch(() => null);
    const data = await readApi(res);
    if (!res || !res.ok) { setError(data.error || 'Could not remove it.'); return; }
    patchBill(billId, (b) => {
      const entries = b.entries.filter((e) => e.id !== entry.id);
      return entries.length ? { ...b, entries } : null;
    });
    applyTotals(data);
  }

  async function deleteBill(billId: string) {
    const res = await fetch(`/api/expenses/bills/${billId}`, { method: 'DELETE', credentials: 'same-origin' }).catch(() => null);
    const data = await readApi(res);
    if (!res || !res.ok) { setError(data.error || 'Could not remove it.'); return; }
    patchBill(billId, () => null);
    applyTotals(data);
  }

  return (
    <div className="flex h-dvh flex-col bg-white font-sans text-neutral-900 antialiased">
      <header className="z-20 border-b border-neutral-200 bg-white/80 pt-[env(safe-area-inset-top)] backdrop-blur-md">
        <div className="mx-auto flex h-14 max-w-3xl items-center justify-between gap-3 px-4">
          <nav aria-label="Breadcrumb" className="flex min-w-0 items-center gap-2 text-sm">
            <BrandMark />
            <span aria-hidden="true" className="text-neutral-300">/</span>
            <span className="truncate font-medium">Expenses</span>
          </nav>
          <div className="flex items-center gap-2">
            <span title="Days in a row you have logged something" className={`inline-flex h-8 items-center gap-1.5 rounded-full border px-2.5 font-mono text-xs transition-colors ${stats.streak ? 'border-orange-200 bg-orange-50 text-orange-700' : 'border-neutral-200 text-neutral-500'}`}>
              <Flame className="size-3.5" aria-hidden="true" />{stats.streak}<span className="sr-only"> day streak</span>
            </span>
            <div className="relative">
              <button type="button" aria-label="Account menu" aria-expanded={menuOpen} onClick={() => setMenuOpen((o) => !o)} className="grid size-8 place-items-center rounded-full bg-gradient-to-br from-neutral-800 to-neutral-950 text-xs font-semibold text-white ring-offset-2 transition hover:ring-2 hover:ring-neutral-200">
                {(first || 'Me').slice(0, 1).toUpperCase()}
              </button>
              {menuOpen ? (
                <div className="msg-in absolute right-0 top-10 z-30 w-60 overflow-hidden rounded-xl border border-neutral-200 bg-white p-1 text-sm shadow-[0_8px_30px_rgba(0,0,0,0.08)]">
                  {name ? <p className="truncate px-3 py-2 text-xs text-neutral-500">{name}</p> : null}
                  <button type="button" onClick={() => prefill('bank balance ')} className="flex h-9 w-full items-center gap-2.5 rounded-lg px-3 text-left hover:bg-neutral-100"><Landmark className="size-4 text-neutral-500" /> {stats.bank === null ? 'Set bank balance' : 'Update bank balance'}</button>
                  <button type="button" onClick={() => prefill('budget ')} className="flex h-9 w-full items-center gap-2.5 rounded-lg px-3 text-left hover:bg-neutral-100"><Target className="size-4 text-neutral-500" /> {stats.budget ? 'Change monthly budget' : 'Set monthly budget'}</button>
                  <div className="my-1 h-px bg-neutral-100" />
                  <Link href="/dashboard" className="flex h-9 items-center gap-2.5 rounded-lg px-3 hover:bg-neutral-100"><BriefcaseBusiness className="size-4 text-neutral-500" /> Insurance agent app</Link>
                  <form action={logout}>
                    <button type="submit" className="flex h-9 w-full items-center gap-2.5 rounded-lg px-3 text-left hover:bg-neutral-100"><LogOut className="size-4 text-neutral-500" /> Log out</button>
                  </form>
                </div>
              ) : null}
            </div>
          </div>
        </div>
        <StatsBar stats={stats} monthLabel={monthLabel} onSet={prefill} />
      </header>

      <main className="flex-1 overflow-y-auto" aria-live="polite">
        <div className="mx-auto max-w-3xl px-4 pb-6 pt-4">
          <div className="flex flex-col gap-5">
            {messages.length === 0 ? <Welcome first={first} onPick={(v) => void send(v)} /> : null}
            {messages.map((m) => m.role === 'user' ? (
              <div key={m.id} className={`flex justify-end ${m.fresh ? 'msg-in' : ''}`}>
                <p className={`max-w-[85%] whitespace-pre-wrap break-words rounded-2xl bg-neutral-100 px-3.5 py-2 text-[15px] leading-relaxed text-neutral-900 transition-opacity ${m.pending ? 'opacity-60' : ''}`}>{m.body}</p>
              </div>
            ) : (
              <BotRow key={m.id} fresh={m.fresh}>
                <p className="whitespace-pre-wrap break-words text-[15px] leading-relaxed text-neutral-800">{m.body}</p>
                {m.bill ? <BillCard bill={m.bill} onUpdate={updateEntry} onDelete={deleteEntry} onDeleteBill={deleteBill} /> : null}
                {m.removed ? <p className="mt-2 inline-flex rounded-md border border-neutral-200 px-1.5 py-0.5 font-mono text-[11px] uppercase tracking-wide text-neutral-500">Removed</p> : null}
                {m.summary ? <SummaryCard summary={m.summary} /> : null}
              </BotRow>
            ))}
            {busy ? (
              <BotRow fresh>
                <div className="space-y-2 pt-1" aria-label={messages[messages.length - 1]?.body.startsWith('📷') ? 'Reading your bill' : 'Saving'}>
                  <div className="shimmer h-3 w-48 rounded" />
                  <div className="shimmer h-3 w-32 rounded" />
                </div>
              </BotRow>
            ) : null}
            <div ref={endRef} />
          </div>
        </div>
      </main>

      <footer className="border-t border-neutral-200 bg-white pb-[max(12px,env(safe-area-inset-bottom))]">
        <div className="mx-auto max-w-3xl px-4 pt-3">
          {error ? <p role="alert" className="msg-in mb-2.5 flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700"><X className="mt-0.5 size-4 shrink-0" />{error}</p> : null}
          {!stats.loggedToday && stats.streak > 0 ? <p className="mb-2.5 text-xs text-neutral-500">Log something today to keep your <span className="font-mono text-orange-700">{stats.streak}</span>-day streak.</p> : null}
          <div className="-mx-4 mb-2.5 flex gap-1.5 overflow-x-auto px-4 [scrollbar-width:none]">
            {stats.quick.map((q) => (
              <button key={q} type="button" disabled={busy} onClick={() => void send(q)} aria-label={`Add ${q} again`} className="h-8 shrink-0 rounded-full border border-neutral-200 bg-white px-3 font-mono text-[12.5px] text-neutral-700 transition hover:border-neutral-400 hover:text-neutral-950 active:scale-[.97] disabled:opacity-50">
                <span className="text-neutral-400">+</span> {q}
              </button>
            ))}
            {QUESTIONS.map((q) => (
              <button key={q} type="button" disabled={busy} onClick={() => void send(q)} className="h-8 shrink-0 rounded-full px-3 text-[13px] text-neutral-500 transition hover:bg-neutral-100 hover:text-neutral-900 active:scale-[.97] disabled:opacity-50">{q}</button>
            ))}
          </div>
          {photo ? (
            <div className="msg-in mb-2.5 flex items-center gap-3 rounded-lg border border-neutral-200 p-2">
              {/* oxlint-disable-next-line next/no-img-element -- local preview of a photo picked on the phone */}
              <img src={photo.preview} alt="Bill to send" className="size-12 rounded-md object-cover" />
              <p className="flex-1 text-sm text-neutral-600">Bill photo attached</p>
              <button type="button" aria-label="Remove photo" onClick={() => { URL.revokeObjectURL(photo.preview); setPhoto(null); }} className="grid size-9 place-items-center rounded-md text-neutral-500 hover:bg-neutral-100"><X className="size-4" /></button>
            </div>
          ) : null}
          <form className="flex items-end gap-1.5 rounded-xl border border-neutral-200 bg-white p-1.5 shadow-[0_1px_2px_rgba(0,0,0,0.04)] transition focus-within:border-neutral-400 focus-within:shadow-[0_0_0_4px_rgba(0,0,0,0.04)]" onSubmit={(e) => { e.preventDefault(); void send(); }}>
            <input ref={fileRef} type="file" accept="image/jpeg,image/png,image/webp" className="hidden" onChange={(e) => {
              const f = e.target.files?.[0];
              e.target.value = '';
              if (!f) return;
              if (photo) URL.revokeObjectURL(photo.preview);
              setPhoto({ file: f, preview: URL.createObjectURL(f) });
            }} />
            <button type="button" aria-label="Attach a bill photo" onClick={() => fileRef.current?.click()} disabled={busy} className="grid size-10 shrink-0 place-items-center rounded-lg text-neutral-500 transition hover:bg-neutral-100 hover:text-neutral-900 disabled:opacity-50">
              <Camera className="size-[18px]" />
            </button>
            <label className="sr-only" htmlFor="expense-message">Message</label>
            <textarea
              id="expense-message"
              ref={boxRef}
              rows={1}
              value={text}
              onChange={(e) => setText(e.target.value)}
              onKeyDown={(e) => { if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) { e.preventDefault(); void send(); } }}
              placeholder="tea 20, or paste a bill / SMS"
              className="min-h-10 flex-1 resize-none bg-transparent px-1 py-2 text-[16px] leading-6 text-neutral-900 outline-none placeholder:text-neutral-400"
            />
            <button type="submit" aria-label="Send" disabled={busy || (!text.trim() && !photo)} className="grid size-10 shrink-0 place-items-center rounded-lg bg-neutral-950 text-white transition hover:bg-neutral-800 active:scale-95 disabled:bg-neutral-200 disabled:text-neutral-400">
              <ArrowUp className="size-[18px]" strokeWidth={2.25} />
            </button>
          </form>
        </div>
      </footer>

      {toast ? <output className="toast-in fixed left-1/2 top-[calc(env(safe-area-inset-top)+124px)] z-40 flex items-center gap-2 rounded-full bg-neutral-950 px-4 py-2 text-sm text-white shadow-lg"><Flame className="size-4 text-orange-400" />{toast}</output> : null}
    </div>
  );
}

/** Always visible under the top bar: bank balance, this month, and the budget. */
function StatsBar({ stats, monthLabel, onSet }: { stats: Stats; monthLabel: string; onSet: (v: string) => void }) {
  const pct = stats.budget ? Math.min(stats.spent / stats.budget, 1) : 0;
  const over = stats.left !== null && stats.left < 0;
  const cell = 'min-w-0 px-4 py-2.5 text-left';
  const label = 'truncate text-[11px] font-medium uppercase tracking-wide text-neutral-500';
  const value = 'mt-0.5 truncate font-mono text-[17px] font-semibold tabular-nums tracking-tight';
  return (
    <div className="border-t border-neutral-200 bg-white">
      <div className="mx-auto grid max-w-3xl grid-cols-3 divide-x divide-neutral-200">
        <button type="button" onClick={() => onSet('bank balance ')} className={`${cell} transition-colors hover:bg-neutral-50`} aria-label={stats.bank === null ? 'Set bank balance' : 'Update bank balance'}>
          <p className={label}>Bank</p>
          {stats.bank === null
            ? <p className="mt-1 inline-flex items-center gap-1 text-[13px] font-medium text-neutral-900 underline decoration-neutral-300 underline-offset-4">Set balance</p>
            : <p className={`${value} ${stats.bank < 0 ? 'text-red-600' : ''}`}>{inr(stats.bank)}</p>}
        </button>
        <div className={cell}>
          <p className={label}>Spent · {monthLabel}</p>
          <p className={value}>{inr(stats.spent)}</p>
        </div>
        {stats.budget ? (
          <button type="button" onClick={() => onSet('budget ')} className={`${cell} relative pb-4 transition-colors hover:bg-neutral-50`} aria-label={`${over ? 'Over budget' : 'Safe to spend today'}, ${Math.round(pct * 100)}% of budget used. Change budget`}>
            <p className={label}>{over ? 'Over budget' : 'Safe today'}</p>
            <p className={`${value} ${over ? 'text-red-600' : ''}`}>{over ? inr(-(stats.left || 0)) : inr(stats.perDay || 0)}</p>
            <span aria-hidden="true" className="absolute inset-x-4 bottom-2 h-0.5 overflow-hidden rounded-full bg-neutral-100">
              <span className={`block h-full rounded-full transition-[width] duration-500 ease-out ${over ? 'bg-red-500' : pct >= 0.8 ? 'bg-amber-500' : 'bg-neutral-900'}`} style={{ width: `${Math.max(2, pct * 100)}%` }} />
            </span>
          </button>
        ) : (
          <div className={cell}>
            <p className={label}>Received</p>
            <p className={`${value} text-emerald-600`}>{inr(stats.received)}</p>
          </div>
        )}
      </div>
    </div>
  );
}

function Welcome({ first, onPick }: { first: string; onPick: (v: string) => void }) {
  return (
    <section className="msg-in rounded-xl border border-neutral-200 p-5">
      <h2 className="text-lg font-semibold tracking-tight">Welcome{first ? `, ${first}` : ''}</h2>
      <p className="mt-1 text-sm leading-relaxed text-neutral-500">Type what you spend, paste a bill or a bank SMS, or attach a bill photo. Start with your bank balance, then every expense comes off it.</p>
      <ul className="mt-4 divide-y divide-neutral-100 overflow-hidden rounded-lg border border-neutral-200">
        {EXAMPLES.map(([cmd, hint]) => (
          <li key={cmd}>
            <button type="button" onClick={() => onPick(cmd)} className="group flex w-full items-center justify-between gap-3 px-3 py-2.5 text-left transition hover:bg-neutral-50">
              <span className="font-mono text-[13px] text-neutral-900">{cmd}</span>
              <span className="flex items-center gap-2 text-[12px] text-neutral-400">{hint}<span aria-hidden="true" className="transition-transform group-hover:translate-x-0.5">→</span></span>
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}

function BotRow({ children, fresh }: { children: React.ReactNode; fresh?: boolean }) {
  return (
    <div className={`flex gap-3 ${fresh ? 'msg-in' : ''}`}>
      <span aria-hidden="true" className="mt-0.5 grid size-6 shrink-0 place-items-center rounded-full border border-neutral-200 bg-white"><span className="size-2 rounded-full bg-neutral-900" /></span>
      <div className="min-w-0 flex-1">{children}</div>
    </div>
  );
}

function Dot({ category }: { category: Category }) {
  return <span aria-hidden="true" className={`inline-block size-2 shrink-0 rounded-full ${CATEGORY_STYLE[category].bar}`} />;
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
    <div className="mt-2.5 overflow-hidden rounded-lg border border-neutral-200">
      <div className="flex items-center justify-between gap-2 border-b border-neutral-200 bg-neutral-50 px-3 py-1.5 font-mono text-[11px] uppercase tracking-wide text-neutral-500">
        <span className="flex min-w-0 items-center gap-1.5"><Check className="size-3 text-emerald-600" strokeWidth={3} /><span className="truncate">{bill.merchant || (bill.source === 'photo' ? 'Bill photo' : bill.source === 'sms' ? 'Bank SMS' : 'Saved')}</span></span>
        <span className="shrink-0">{shortDate(bill.bill_date)}{bill.payment ? ` · ${bill.payment}` : ''}</span>
      </div>
      <ul className="divide-y divide-neutral-100">
        {bill.entries.map((e) => editing === e.id ? (
          <EditRow key={e.id} entry={e} onCancel={() => setEditing(null)} onSave={(patch) => { setEditing(null); onUpdate(bill.id, e, patch); }} />
        ) : (
          <li key={e.id} className="group flex items-center gap-2 px-3 py-2 transition-colors hover:bg-neutral-50">
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-medium capitalize text-neutral-900">{e.item}</p>
              <span className="mt-0.5 flex items-center gap-1.5">
                <Dot category={e.category} />
                <label className="sr-only" htmlFor={`cat-${e.id}`}>Category for {e.item}</label>
                <select id={`cat-${e.id}`} value={e.category} onChange={(ev) => onUpdate(bill.id, e, { category: ev.target.value as Category })} className="-ml-0.5 max-w-full cursor-pointer appearance-none rounded bg-transparent px-0.5 text-[12px] text-neutral-500 outline-none hover:text-neutral-900 focus-visible:ring-2 focus-visible:ring-neutral-300">
                  {CATEGORIES.map((c) => <option key={c} value={c}>{c}</option>)}
                </select>
              </span>
            </div>
            <p className={`shrink-0 font-mono text-sm font-medium tabular-nums ${e.kind === 'income' ? 'text-emerald-600' : 'text-neutral-900'}`}>{e.kind === 'income' ? '+' : ''}{inr(e.amount)}</p>
            <div className="flex shrink-0 items-center opacity-60 transition-opacity group-hover:opacity-100">
              <button type="button" aria-label={`Edit ${e.item}`} onClick={() => setEditing(e.id)} className="grid size-8 place-items-center rounded-md text-neutral-500 hover:bg-neutral-100 hover:text-neutral-900"><Pencil className="size-3.5" /></button>
              <button type="button" aria-label={`Remove ${e.item}`} onClick={() => onDelete(bill.id, e)} className="grid size-8 place-items-center rounded-md text-neutral-500 hover:bg-red-50 hover:text-red-600"><Trash2 className="size-3.5" /></button>
            </div>
          </li>
        ))}
      </ul>
      {bill.entries.length > 1 ? (
        <div className="flex items-center justify-between border-t border-neutral-200 bg-neutral-50 px-3 py-2">
          <button type="button" onClick={() => onDeleteBill(bill.id)} className="text-[12px] text-neutral-500 transition hover:text-red-600">Remove all</button>
          <p className="font-mono text-sm font-semibold tabular-nums">{spent ? inr(spent) : ''}{spent && received ? ' · ' : ''}{received ? <span className="text-emerald-600">+{inr(received)}</span> : ''}</p>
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
    <li className="flex items-center gap-1.5 bg-neutral-50 px-3 py-2">
      <label className="sr-only" htmlFor={`item-${entry.id}`}>Item name</label>
      <input id={`item-${entry.id}`} value={item} onChange={(e) => setItem(e.target.value)} className="min-w-0 flex-1 rounded-md border border-neutral-300 bg-white px-2 py-1.5 text-[16px] outline-none focus:border-neutral-900" />
      <label className="sr-only" htmlFor={`amt-${entry.id}`}>Amount</label>
      <input id={`amt-${entry.id}`} value={amount} inputMode="decimal" onChange={(e) => setAmount(e.target.value)} className="w-24 rounded-md border border-neutral-300 bg-white px-2 py-1.5 text-right font-mono text-[16px] outline-none focus:border-neutral-900" />
      <button type="button" aria-label="Save" disabled={!valid} onClick={() => onSave({ item: item.trim(), amount: Number(amount) })} className="grid size-8 place-items-center rounded-md bg-neutral-950 text-white disabled:bg-neutral-300"><Check className="size-4" /></button>
      <button type="button" aria-label="Cancel" onClick={onCancel} className="grid size-8 place-items-center rounded-md text-neutral-500 hover:bg-neutral-200"><X className="size-4" /></button>
    </li>
  );
}

function SummaryCard({ summary }: { summary: Summary }) {
  const expenses = summary.categories.filter((c) => c.kind === 'expense');
  const max = Math.max(1, ...expenses.map((c) => c.amount));
  return (
    <div className="mt-2.5 overflow-hidden rounded-lg border border-neutral-200">
      <div className="flex items-center justify-between border-b border-neutral-200 bg-neutral-50 px-3 py-1.5 font-mono text-[11px] uppercase tracking-wide text-neutral-500">
        <span>{summary.label}{summary.category ? ` · ${summary.category}` : ''}</span>
        <span>{shortDate(summary.from)}{summary.from !== summary.to ? ` – ${shortDate(summary.to)}` : ''}</span>
      </div>
      <div className="grid grid-cols-2 divide-x divide-neutral-200 border-b border-neutral-200">
        <div className="px-3 py-2.5"><p className="text-[12px] text-neutral-500">Spent</p><p className="font-mono text-lg font-semibold tabular-nums">{inr(summary.spent)}</p></div>
        <div className="px-3 py-2.5"><p className="text-[12px] text-neutral-500">Received</p><p className="font-mono text-lg font-semibold tabular-nums text-emerald-600">{inr(summary.received)}</p></div>
      </div>
      {expenses.length ? (
        <ul className="space-y-1 p-2">
          {expenses.slice(0, 8).map((c) => (
            <li key={c.category} className="relative overflow-hidden rounded-md">
              <div aria-hidden="true" className="absolute inset-y-0 left-0 rounded-md bg-neutral-100 transition-[width] duration-500 ease-out" style={{ width: `${Math.max(3, (c.amount / max) * 100)}%` }} />
              <div className="relative flex items-center justify-between gap-2 px-2.5 py-1.5 text-[13px]">
                <span className="flex items-center gap-2 text-neutral-800"><Dot category={c.category} />{c.category}</span>
                <span className="font-mono tabular-nums text-neutral-700">{inr(c.amount)}</span>
              </div>
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}
