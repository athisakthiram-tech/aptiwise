import { NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { respond, summarize, type Reply } from '@/lib/expenses/chat';
import { GeminiError, readWithGemini } from '@/lib/expenses/gemini';
import { periodRange } from '@/lib/expenses/parse';
import { buildStats, milestoneLine, readBudget, streakFrom } from '@/lib/expenses/insights';
import { loadHabitData, supabaseStore } from '@/lib/expenses/store';

export const dynamic = 'force-dynamic';

const noStore = { 'Cache-Control': 'private, no-store' };
const PHOTO_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp']);
const MAX_PHOTO_BYTES = 5 * 1024 * 1024;
const PHOTOS_PER_DAY = 40;

function toBase64(bytes: Uint8Array) {
  let s = '';
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(s);
}

/**
 * POST /api/expenses/chat
 * JSON { text } or multipart form { text?, photo } (bill photo, JPEG/PNG/WebP up to 5 MB).
 * Saves the message, replies, and returns both plus this month's totals.
 */
export async function POST(request: Request) {
  const supabase = await createClient();
  const { data: { user }, error: authError } = await supabase.auth.getUser();
  if (authError || !user) return NextResponse.json({ error: 'Please log in again.' }, { status: 401, headers: noStore });

  let text = '';
  let photo: { base64: string; mime: string } | undefined;
  try {
    if ((request.headers.get('content-type') || '').includes('multipart/form-data')) {
      const form = await request.formData();
      const t = form.get('text');
      text = typeof t === 'string' ? t : '';
      const file = form.get('photo');
      if (file && typeof file === 'object' && 'arrayBuffer' in file) {
        const f = file as File;
        if (!PHOTO_TYPES.has(f.type)) return NextResponse.json({ error: 'Send the bill as a JPG or PNG photo.' }, { status: 400, headers: noStore });
        if (f.size > MAX_PHOTO_BYTES) return NextResponse.json({ error: 'That photo is too large. Try again.' }, { status: 400, headers: noStore });
        photo = { base64: toBase64(new Uint8Array(await f.arrayBuffer())), mime: f.type };
      }
    } else {
      const body = (await request.json()) as { text?: unknown };
      text = typeof body.text === 'string' ? body.text : '';
    }
  } catch {
    return NextResponse.json({ error: 'Invalid message.' }, { status: 400, headers: noStore });
  }
  text = text.slice(0, 4000).trim();
  if (!text && !photo) return NextResponse.json({ error: 'Type a message or add a photo.' }, { status: 400, headers: noStore });

  const store = supabaseStore(supabase, user.id, readBudget(user.user_metadata));
  const habit = await loadHabitData(supabase);
  const streakBefore = streakFrom(habit.billCreatedAts, new Date()).streak;
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  const reader = apiKey ? (input: Parameters<typeof readWithGemini>[0]) => readWithGemini(input, { apiKey, model: process.env.GEMINI_MODEL }) : null;

  const { data: userMsg } = await supabase
    .from('expense_messages')
    .insert({ user_id: user.id, role: 'user', body: photo ? (text ? `📷 Bill photo: ${text}` : '📷 Bill photo').slice(0, 4000) : text })
    .select('id,role,body,created_at')
    .single();

  let reply: Reply;
  try {
    if (photo) {
      // Keep the free daily photo quota for everyone
      const since = new Date(Date.now() - 86400_000).toISOString();
      const { count } = await supabase.from('expense_bills').select('id', { count: 'exact', head: true }).eq('source', 'photo').gte('created_at', since);
      if ((count || 0) >= PHOTOS_PER_DAY) reply = { text: `You have sent ${PHOTOS_PER_DAY} bill photos today. Please type or paste the bill instead, or try again tomorrow.` };
      else reply = await respond({ text, photo }, { store, reader });
    } else reply = await respond({ text }, { store, reader });
  } catch (error) {
    if (error instanceof GeminiError) {
      reply = { text: error.code === 'quota' ? "The free bill reader is busy for today. Please type or paste the bill instead." : "I couldn't read that bill right now. Please try again, or type it." };
    } else {
      console.error('Expense chat failed', error instanceof Error ? error.message : error);
      reply = { text: 'Something went wrong while saving. Please try again.' };
    }
  }

  if (reply.bill) {
    habit.billCreatedAts.unshift(new Date().toISOString());
    const cheer = milestoneLine(streakBefore, streakFrom(habit.billCreatedAts, new Date()).streak);
    if (cheer) reply = { ...reply, text: `${reply.text}\n${cheer}` };
  }

  const { data: botMsg } = await supabase
    .from('expense_messages')
    .insert({ user_id: user.id, role: 'bot', body: reply.text, bill_id: reply.bill?.id ?? null, data: reply.summary ? { summary: reply.summary } : null })
    .select('id,role,body,created_at')
    .single();

  const range = periodRange('month');
  const month = summarize(await store.entriesBetween(range.from, range.to).catch(() => []), 'month', null, new Date());
  if (reply.bill) for (const e of reply.bill.entries) habit.recentEntries.unshift({ item: e.item, amount: e.amount, kind: e.kind });
  const stats = buildStats({ ...habit, spent: month.spent, received: month.received, budget: store.getBudget ? await store.getBudget() : null });
  return NextResponse.json(
    {
      user: userMsg,
      bot: botMsg ? { ...botMsg, bill: reply.bill ?? null, summary: reply.summary ?? null } : { id: -1, role: 'bot', body: reply.text, created_at: new Date().toISOString(), bill: reply.bill ?? null, summary: reply.summary ?? null },
      removedBillId: reply.removedBillId ?? null,
      month: { spent: month.spent, received: month.received },
      stats,
    },
    { headers: noStore },
  );
}
