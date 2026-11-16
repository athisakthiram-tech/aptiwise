'use client';

import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';
import { ArrowUp, BriefcaseBusiness, Camera, Check, LogOut, MoreHorizontal, Pencil, Trash2, X, Zap } from 'lucide-react';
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

const QUESTIONS = ['Today', 'This month', 'Undo'];
const EXAMPLES = ['tea 20', 'petrol 500 card', 'salary 45000 credited', 'budget 20000'];
const CONFETTI = ['#14b8a6', '#f59e0b', '#ec4899', '#6366f1', '#22c55e', '#f97316'];

function inr(n: number) {
  const v = Math.round(n * 100) / 100;
  return '₹' + v.toLocaleString('en-IN', { minimumFractionDigits: v % 1 ? 2 : 0, maximumFractionDigits: 2 });
}
function shortDate(iso: string) {
  return new Date(iso + 'T00:00:00').toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });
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
  const [party, setParty] = useState(0);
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
    box.style.height = Math.min(box.scrollHeight, 140) + 'px';
  }, [text]);
  useEffect(() => {
    if (!party) return;
    const t = window.setTimeout(() => setParty(0), 2200);
    return () => window.clearTimeout(t);
  }, [party]);

  function setTotals(month: Month) {
    setStats((s) => ({ ...s, spent: month.spent, received: month.received, ...safeToSpend(s.budget, month.spent, new Date()) }));
  }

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
      if (data.stats) {
        const before = stats.streak;
        setStats(data.stats);
        if (bot.bill) buzz(12);
        if (bot.bill && data.stats.streak > before && /🔥/.test(bot.body)) { setParty((n) => n + 1); buzz([20, 60, 20]); }
      } else if (data.month) setTotals(data.month);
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
    setTotals(data.month);
  }

  async function deleteEntry(billId: string, entry: SavedEntry) {
    const res = await fetch(`/api/expenses/entries/${entry.id}`, { method: 'DELETE', credentials: 'same-origin' }).catch(() => null);
    const data = await readApi(res);
    if (!res || !res.ok || !data.month) { setError(data.error || 'Could not remove it.'); return; }
    patchBill(billId, (b) => {
      const entries = b.entries.filter((e) => e.id !== entry.id);
      return entries.length ? { ...b, entries } : null;
    });
    setTotals(data.month);
  }

  async function deleteBill(billId: string) {
    const res = await fetch(`/api/expenses/bills/${billId}`, { method: 'DELETE', credentials: 'same-origin' }).catch(() => null);
    const data = await readApi(res);
    if (!res || !res.ok || !data.month) { setError(data.error || 'Could not remove it.'); return; }
    patchBill(billId, () => null);
    setTotals(data.month);
  }

  const nudge = !stats.loggedToday && stats.streak > 0;
  return (
    <div className="flex h-dvh flex-col bg-[#F3F5F9]">
      {party ? <Confetti key={party} /> : null}
      <header className="z-10 px-3 pt-[max(10px,env(safe-area-inset-top))]">
        <div className="mx-auto max-w-2xl">
          <div className="flex h-12 items-center justify-between gap-2 px-1">
            <div className="flex min-w-0 items-center gap-2.5">
              <BrandMark />
              <div className="min-w-0">
                <p className="truncate text-[15px] font-semibold leading-tight text-slate-950">{first ? `Hi, ${first}` : 'Hi there'}</p>
                <p className="truncate text-xs text-slate-500">Your money, one message at a time</p>
              </div>
            </div>
            <div className="flex items-center gap-1.5">
              <span title="Days in a row you have tracked" className={`flex h-9 items-center gap-1 rounded-full px-3 text-sm font-semibold ${stats.streak ? 'bg-orange-100 text-orange-700' : 'bg-white text-slate-400 ring-1 ring-slate-200'}`}>
                <span className={stats.streak ? 'flame' : ''} aria-hidden="true">🔥</span>{stats.streak}<span className="sr-only"> day streak</span>
              </span>
              <div className="relative">
                <button type="button" aria-label="Menu" aria-expanded={menuOpen} onClick={() => setMenuOpen((o) => !o)} className="grid size-11 place-items-center rounded-full text-slate-600 hover:bg-white">
                  <MoreHorizontal className="size-5" />
                </button>
                {menuOpen ? (
                  <div className="absolute right-0 top-12 z-20 w-60 rounded-2xl border border-slate-200 bg-white p-1.5 shadow-xl">
                    <button type="button" onClick={() => { setMenuOpen(false); setText('budget '); boxRef.current?.focus(); }} className="flex h-11 w-full items-center gap-3 rounded-xl px-3 text-sm font-medium text-slate-700 hover:bg-slate-50">
                      <span aria-hidden="true">🎯</span> {stats.budget ? 'Change monthly budget' : 'Set monthly budget'}
                    </button>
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
          </div>
          <MoneyCard stats={stats} monthLabel={monthLabel} onSetBudget={() => { setText('budget '); boxRef.current?.focus(); }} />
        </div>
      </header>

      <main className="flex-1 overflow-y-auto" aria-live="polite">
        <div className="mx-auto flex max-w-2xl flex-col gap-3 px-3 pb-4 pt-3">
          {messages.length === 0 ? (
            <BotBubble fresh>
              <p className="text-[15px] font-semibold text-slate-900">Hi{first ? ` ${first}` : ''} 👋 Tell me what you spend, like a message to a friend.</p>
              <p className="mt-1.5 text-sm leading-relaxed text-slate-600">Type it, paste a bill or a bank SMS, or tap 📷 for a bill photo. I&apos;ll split it into items, sort it, and show you where your money goes.</p>
              <p className="mt-3 text-xs font-semibold uppercase tracking-wide text-slate-400">Try one</p>
              <div className="mt-1.5 flex flex-wrap gap-2">
                {EXAMPLES.map((ex) => (
                  <button key={ex} type="button" onClick={() => void send(ex)} className="rounded-full bg-teal-50 px-3.5 py-2 text-sm font-semibold text-teal-800 ring-1 ring-teal-200 active:scale-95">{ex}</button>
                ))}
              </div>
            </BotBubble>
          ) : null}
          {messages.map((m) => m.role === 'user' ? (
            <div key={m.id} className={`flex justify-end ${m.fresh ? 'msg-in' : ''}`}>
              <p className={`max-w-[82%] whitespace-pre-wrap break-words rounded-[22px] rounded-br-md bg-gradient-to-br from-teal-600 to-teal-800 px-4 py-2.5 text-[15px] leading-snug text-white shadow-sm shadow-teal-900/10 ${m.pending ? 'opacity-70' : ''}`}>{m.body}</p>
            </div>
          ) : (
            <BotBubble key={m.id} fresh={m.fresh}>
              <p className="whitespace-pre-wrap break-words text-[15px] leading-snug text-slate-800">{m.body}</p>
              {m.bill ? <BillCard bill={m.bill} fresh={Boolean(m.fresh)} onUpdate={updateEntry} onDelete={deleteEntry} onDeleteBill={deleteBill} /> : null}
              {m.removed ? <p className="mt-2 inline-block rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-medium text-slate-500">Removed</p> : null}
              {m.summary ? <SummaryCard summary={m.summary} /> : null}
            </BotBubble>
          ))}
          {busy ? (
            <BotBubble fresh><p className="flex items-center gap-2 text-sm text-slate-500"><span className="inline-flex gap-1"><span className="size-1.5 animate-bounce rounded-full bg-teal-500" /><span className="size-1.5 animate-bounce rounded-full bg-teal-500 [animation-delay:120ms]" /><span className="size-1.5 animate-bounce rounded-full bg-teal-500 [animation-delay:240ms]" /></span>{messages[messages.length - 1]?.body.startsWith('📷') ? 'Reading your bill…' : 'Saving…'}</p></BotBubble>
          ) : null}
          <div ref={endRef} />
        </div>
      </main>

      <footer className="px-3 pb-[max(12px,env(safe-area-inset-bottom))]">
        <div className="mx-auto max-w-2xl">
          {error ? <p role="alert" className="mb-2 rounded-2xl bg-rose-50 px-3.5 py-2.5 text-sm text-rose-700 ring-1 ring-rose-200">{error}</p> : null}
          {nudge ? <p className="mb-2 rounded-2xl bg-orange-50 px-3.5 py-2 text-sm font-medium text-orange-800 ring-1 ring-orange-200">Add today&apos;s first expense to keep your <span aria-hidden="true">🔥</span> {stats.streak}-day streak</p> : null}
          <div className="-mx-1 mb-2 flex gap-2 overflow-x-auto px-1 pb-1 [scrollbar-width:none]">
            {stats.quick.map((q) => (
              <button key={q} type="button" disabled={busy} onClick={() => void send(q)} aria-label={`Add ${q} again`} className="flex shrink-0 items-center gap-1 rounded-full bg-white px-3.5 py-2 text-sm font-semibold text-slate-800 shadow-sm ring-1 ring-slate-200 active:scale-95 disabled:opacity-50">
                <Zap className="size-3.5 fill-amber-400 text-amber-500" />{q}
              </button>
            ))}
            {QUESTIONS.map((q) => (
              <button key={q} type="button" disabled={busy} onClick={() => void send(q)} className="shrink-0 rounded-full bg-slate-200/70 px-3.5 py-2 text-sm font-medium text-slate-700 active:scale-95 disabled:opacity-50">{q}</button>
            ))}
          </div>
          {photo ? (
            <div className="mb-2 flex items-center gap-3 rounded-2xl bg-white p-2 shadow-sm ring-1 ring-slate-200">
              {/* oxlint-disable-next-line next/no-img-element -- local preview of a photo picked on the phone */}
              <img src={photo.preview} alt="Bill to send" className="size-14 rounded-xl object-cover" />
              <p className="flex-1 text-sm text-slate-600">Bill ready. Add a note or tap send.</p>
              <button type="button" aria-label="Remove photo" onClick={() => { URL.revokeObjectURL(photo.preview); setPhoto(null); }} className="grid size-10 place-items-center rounded-xl text-slate-500 hover:bg-slate-100"><X className="size-4" /></button>
            </div>
          ) : null}
          <form className="flex items-end gap-2 rounded-[28px] bg-white p-1.5 shadow-lg shadow-slate-300/40 ring-1 ring-slate-200" onSubmit={(e) => { e.preventDefault(); void send(); }}>
            <input ref={fileRef} type="file" accept="image/jpeg,image/png,image/webp" className="hidden" onChange={(e) => {
              const f = e.target.files?.[0];
              e.target.value = '';
              if (!f) return;
              if (photo) URL.revokeObjectURL(photo.preview);
              setPhoto({ file: f, preview: URL.createObjectURL(f) });
            }} />
            <button type="button" aria-label="Send a bill photo" onClick={() => fileRef.current?.click()} disabled={busy} className="grid size-11 shrink-0 place-items-center rounded-full text-slate-500 hover:bg-slate-100 disabled:opacity-50">
              <Camera className="size-[22px]" />
            </button>
            <label className="sr-only" htmlFor="expense-message">Message</label>
            <textarea
              id="expense-message"
              ref={boxRef}
              rows={1}
              value={text}
              onChange={(e) => setText(e.target.value)}
              onKeyDown={(e) => { if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) { e.preventDefault(); void send(); } }}
              placeholder="tea 20, or paste a bill…"
              className="min-h-11 flex-1 resize-none bg-transparent px-1 py-2.5 text-[16px] leading-snug text-slate-900 outline-none placeholder:text-slate-400"
            />
            <button type="submit" aria-label="Send" disabled={busy || (!text.trim() && !photo)} className="grid size-11 shrink-0 place-items-center rounded-full bg-gradient-to-br from-teal-500 to-teal-700 text-white shadow-md shadow-teal-700/30 transition active:scale-90 disabled:from-slate-300 disabled:to-slate-300 disabled:shadow-none">
              <ArrowUp className="size-5" strokeWidth={2.5} />
            </button>
          </form>
        </div>
      </footer>
    </div>
  );
}

/** The month at a glance: budget ring and "safe to spend today", or simply what was spent. */
function MoneyCard({ stats, monthLabel, onSetBudget }: { stats: Stats; monthLabel: string; onSetBudget: () => void }) {
  const balance = stats.received - stats.spent;
  const pct = stats.budget ? Math.min(stats.spent / stats.budget, 1) : 0;
  const over = stats.budget !== null && stats.left !== null && stats.left < 0;
  const warn = stats.budget !== null && !over && pct >= 0.8;
  const ringColor = over ? '#fb7185' : warn ? '#fbbf24' : '#5eead4';
  const R = 30, len = 2 * Math.PI * R;
  return (
    <section aria-label={`${monthLabel} summary`} className="relative mt-1 overflow-hidden rounded-[26px] bg-gradient-to-br from-teal-700 via-teal-800 to-slate-900 p-4 text-white shadow-lg shadow-teal-900/20">
      <div aria-hidden="true" className="pointer-events-none absolute -right-10 -top-16 size-48 rounded-full bg-teal-400/20 blur-2xl" />
      {stats.budget ? (
        <div className="relative flex items-center gap-4">
          <span className="sr-only">{Math.round(pct * 100)}% of budget used.</span>
          <svg width="76" height="76" viewBox="0 0 76 76" aria-hidden="true" className="shrink-0">
            <circle cx="38" cy="38" r={R} fill="none" stroke="rgba(255,255,255,.15)" strokeWidth="8" />
            <circle cx="38" cy="38" r={R} fill="none" stroke={ringColor} strokeWidth="8" strokeLinecap="round" strokeDasharray={len} strokeDashoffset={len * (1 - pct)} transform="rotate(-90 38 38)" className="ring-fill" style={{ ['--ring-len' as string]: String(len) }} />
            <text x="38" y="43" textAnchor="middle" fill="white" fontSize="15" fontWeight="700">{Math.round(pct * 100)}%</text>
          </svg>
          <div className="min-w-0">
            {over ? (
              <>
                <p className="text-xs font-medium text-rose-200">Over budget by</p>
                <p className="text-3xl font-bold tracking-tight">{inr(Math.abs(stats.left || 0))}</p>
                <p className="mt-0.5 text-xs text-teal-100/80">Spent {inr(stats.spent)} of {inr(stats.budget)} in {monthLabel}</p>
              </>
            ) : (
              <>
                <p className="text-xs font-medium text-teal-100/90">Safe to spend today</p>
                <p className="text-3xl font-bold tracking-tight">{inr(stats.perDay || 0)}</p>
                <p className="mt-0.5 text-xs text-teal-100/80">{inr(stats.left || 0)} left for {stats.daysLeft} day{stats.daysLeft > 1 ? 's' : ''} · budget {inr(stats.budget)}</p>
              </>
            )}
          </div>
        </div>
      ) : (
        <div className="relative flex items-end justify-between gap-3">
          <div>
            <p className="text-xs font-medium text-teal-100/90">Spent in {monthLabel}</p>
            <p className="text-3xl font-bold tracking-tight">{inr(stats.spent)}</p>
          </div>
          <button type="button" onClick={onSetBudget} className="mb-1 shrink-0 rounded-full bg-white/15 px-3.5 py-2 text-xs font-semibold text-white ring-1 ring-white/25 hover:bg-white/25">🎯 Set a budget</button>
        </div>
      )}
      <div className="relative mt-3 grid grid-cols-3 gap-2 border-t border-white/10 pt-3 text-xs">
        <div><p className="text-teal-100/70">Spent</p><p className="text-sm font-semibold">{inr(stats.spent)}</p></div>
        <div><p className="text-teal-100/70">Received</p><p className="text-sm font-semibold text-emerald-300">{inr(stats.received)}</p></div>
        <div><p className="text-teal-100/70">Balance</p><p className={`text-sm font-semibold ${balance < 0 ? 'text-rose-300' : ''}`}>{balance < 0 ? '-' : ''}{inr(Math.abs(balance))}</p></div>
      </div>
    </section>
  );
}

function Confetti() {
  // Fixed positions so the burst looks the same every time (and renders the same on server and phone)
  const pieces = Array.from({ length: 36 }, (_, i) => ({ left: (i * 53) % 100, dx: ((i * 37) % 80) - 40, delay: (i % 9) * 0.06, color: CONFETTI[i % CONFETTI.length] }));
  return <div aria-hidden="true">{pieces.map((p, i) => <span key={i} className="confetti-piece" style={{ left: `${p.left}%`, background: p.color, animationDelay: `${p.delay}s`, ['--dx' as string]: `${p.dx}px` }} />)}</div>;
}

function BotBubble({ children, fresh }: { children: React.ReactNode; fresh?: boolean }) {
  return (
    <div className={`flex items-end gap-2 ${fresh ? 'msg-in' : ''}`}>
      <span aria-hidden="true" className="mb-1 grid size-7 shrink-0 place-items-center rounded-full bg-white text-sm shadow-sm ring-1 ring-slate-200">🪙</span>
      <div className="w-full max-w-[88%] rounded-[22px] rounded-bl-md bg-white px-4 py-3 shadow-sm ring-1 ring-slate-200/70">{children}</div>
    </div>
  );
}

function CategoryIcon({ category, size = 'size-9' }: { category: Category; size?: string }) {
  const s = CATEGORY_STYLE[category];
  return <span aria-hidden="true" className={`grid ${size} shrink-0 place-items-center rounded-2xl text-lg ${s.bg}`}>{s.icon}</span>;
}

function BillCard({ bill, fresh, onUpdate, onDelete, onDeleteBill }: {
  bill: SavedBill;
  fresh: boolean;
  onUpdate: (billId: string, e: SavedEntry, patch: Partial<Pick<SavedEntry, 'category' | 'item' | 'amount'>>) => void;
  onDelete: (billId: string, e: SavedEntry) => void;
  onDeleteBill: (billId: string) => void;
}) {
  const [editing, setEditing] = useState<string | null>(null);
  const spent = bill.entries.filter((e) => e.kind === 'expense').reduce((s, e) => s + e.amount, 0);
  const received = bill.entries.filter((e) => e.kind === 'income').reduce((s, e) => s + e.amount, 0);
  return (
    <div className="mt-2.5 overflow-hidden rounded-2xl bg-slate-50 ring-1 ring-slate-200/80">
      <div className="flex items-center justify-between gap-2 px-3 pb-1 pt-2.5 text-xs text-slate-500">
        <span className="flex min-w-0 items-center gap-1.5 font-semibold text-slate-700">
          <span className={`grid size-5 place-items-center rounded-full bg-emerald-500 text-white ${fresh ? 'saved-pop' : ''}`}><Check className="size-3" strokeWidth={3} /></span>
          <span className="truncate">{bill.merchant || (bill.source === 'photo' ? 'Bill photo' : bill.source === 'sms' ? 'From SMS' : 'Saved')}</span>
        </span>
        <span className="shrink-0">{shortDate(bill.bill_date)}{bill.payment ? ` · ${bill.payment.toUpperCase()}` : ''}</span>
      </div>
      <ul>
        {bill.entries.map((e) => editing === e.id ? (
          <EditRow key={e.id} entry={e} onCancel={() => setEditing(null)} onSave={(patch) => { setEditing(null); onUpdate(bill.id, e, patch); }} />
        ) : (
          <li key={e.id} className="flex items-center gap-2.5 px-3 py-2">
            <CategoryIcon category={e.category} />
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-semibold capitalize text-slate-900">{e.item}</p>
              <label className="sr-only" htmlFor={`cat-${e.id}`}>Category for {e.item}</label>
              <select id={`cat-${e.id}`} value={e.category} onChange={(ev) => onUpdate(bill.id, e, { category: ev.target.value as Category })} className={`-ml-1 max-w-full appearance-none rounded-md bg-transparent px-1 py-0 text-xs font-medium ${CATEGORY_STYLE[e.category].text}`}>
                {CATEGORIES.map((c) => <option key={c} value={c}>{c}</option>)}
              </select>
            </div>
            <p className={`shrink-0 text-[15px] font-bold tabular-nums ${e.kind === 'income' ? 'text-emerald-600' : 'text-slate-900'}`}>{e.kind === 'income' ? '+' : ''}{inr(e.amount)}</p>
            <button type="button" aria-label={`Edit ${e.item}`} onClick={() => setEditing(e.id)} className="grid size-9 shrink-0 place-items-center rounded-xl text-slate-400 hover:bg-white hover:text-slate-700"><Pencil className="size-4" /></button>
            <button type="button" aria-label={`Remove ${e.item}`} onClick={() => onDelete(bill.id, e)} className="-ml-1 grid size-9 shrink-0 place-items-center rounded-xl text-slate-400 hover:bg-rose-50 hover:text-rose-600"><Trash2 className="size-4" /></button>
          </li>
        ))}
      </ul>
      {bill.entries.length > 1 ? (
        <div className="flex items-center justify-between border-t border-slate-200/80 px-3 py-2 text-sm">
          <button type="button" onClick={() => onDeleteBill(bill.id)} className="text-xs font-medium text-slate-400 hover:text-rose-600">Remove all</button>
          <p className="font-bold tabular-nums text-slate-900">{spent ? `Total ${inr(spent)}` : ''}{spent && received ? ' · ' : ''}{received ? <span className="text-emerald-600">+{inr(received)}</span> : ''}</p>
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
    <li className="flex items-center gap-2 bg-amber-50 px-3 py-2">
      <label className="sr-only" htmlFor={`item-${entry.id}`}>Item name</label>
      <input id={`item-${entry.id}`} value={item} onChange={(e) => setItem(e.target.value)} className="min-w-0 flex-1 rounded-xl border border-slate-300 bg-white px-2.5 py-2 text-[16px]" />
      <label className="sr-only" htmlFor={`amt-${entry.id}`}>Amount</label>
      <input id={`amt-${entry.id}`} value={amount} inputMode="decimal" onChange={(e) => setAmount(e.target.value)} className="w-24 rounded-xl border border-slate-300 bg-white px-2.5 py-2 text-right text-[16px]" />
      <button type="button" aria-label="Save" disabled={!valid} onClick={() => onSave({ item: item.trim(), amount: Number(amount) })} className="grid size-9 place-items-center rounded-xl bg-teal-600 text-white disabled:bg-slate-300"><Check className="size-4" /></button>
      <button type="button" aria-label="Cancel" onClick={onCancel} className="grid size-9 place-items-center rounded-xl text-slate-500 hover:bg-slate-200"><X className="size-4" /></button>
    </li>
  );
}

function SummaryCard({ summary }: { summary: Summary }) {
  const expenses = summary.categories.filter((c) => c.kind === 'expense');
  const max = Math.max(1, ...expenses.map((c) => c.amount));
  return (
    <div className="mt-2.5 rounded-2xl bg-slate-50 p-3 ring-1 ring-slate-200/80">
      <p className="text-xs font-medium text-slate-500">{summary.label}{summary.category ? ` · ${summary.category}` : ''} · {shortDate(summary.from)}{summary.from !== summary.to ? ` – ${shortDate(summary.to)}` : ''}</p>
      <div className="mt-1 flex gap-6">
        <div><p className="text-xs text-slate-500">Spent</p><p className="text-xl font-bold tabular-nums text-slate-950">{inr(summary.spent)}</p></div>
        {summary.received ? <div><p className="text-xs text-slate-500">Received</p><p className="text-xl font-bold tabular-nums text-emerald-600">{inr(summary.received)}</p></div> : null}
      </div>
      {expenses.length ? (
        <ul className="mt-3 space-y-2.5">
          {expenses.slice(0, 8).map((c) => (
            <li key={c.category} className="flex items-center gap-2.5">
              <CategoryIcon category={c.category} size="size-8" />
              <div className="min-w-0 flex-1">
                <div className="flex justify-between text-xs"><span className="font-semibold text-slate-700">{c.category}</span><span className="font-semibold tabular-nums text-slate-700">{inr(c.amount)}</span></div>
                <div className="mt-1 h-2 rounded-full bg-slate-200/70"><div className={`h-2 rounded-full ${CATEGORY_STYLE[c.category].bar}`} style={{ width: `${Math.max(4, (c.amount / max) * 100)}%` }} /></div>
              </div>
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}
