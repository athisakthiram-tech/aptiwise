import { NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { isCategory, kindOfCategory } from '@/lib/expenses/categories';
import { summarize } from '@/lib/expenses/chat';
import { periodRange } from '@/lib/expenses/parse';
import { supabaseStore, toEntry } from '@/lib/expenses/store';

export const dynamic = 'force-dynamic';
const noStore = { 'Cache-Control': 'private, no-store' };
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

async function monthTotals(supabase: Awaited<ReturnType<typeof createClient>>, userId: string) {
  const range = periodRange('month');
  const s = summarize(await supabaseStore(supabase, userId).entriesBetween(range.from, range.to).catch(() => []), 'month', null, new Date());
  return { spent: s.spent, received: s.received };
}

/** PATCH /api/expenses/entries/:id  { category?, item?, amount? }: fix one item */
export async function PATCH(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!UUID.test(id)) return NextResponse.json({ error: 'Not found.' }, { status: 404, headers: noStore });
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: 'Please log in again.' }, { status: 401, headers: noStore });
  let body: Record<string, unknown>;
  try { body = (await request.json()) as Record<string, unknown>; } catch { return NextResponse.json({ error: 'Invalid request.' }, { status: 400, headers: noStore }); }

  const patch: Record<string, unknown> = {};
  if (body.category !== undefined) {
    if (!isCategory(body.category)) return NextResponse.json({ error: 'Unknown category.' }, { status: 400, headers: noStore });
    patch.category = body.category;
    patch.kind = kindOfCategory(body.category); // choosing "Salary" makes it money received
  }
  if (body.item !== undefined) {
    const item = typeof body.item === 'string' ? body.item.replace(/\s+/g, ' ').trim().slice(0, 120) : '';
    if (!item) return NextResponse.json({ error: 'Enter a name.' }, { status: 400, headers: noStore });
    patch.item = item;
  }
  if (body.amount !== undefined) {
    const amount = Math.round(Number(body.amount) * 100) / 100;
    if (!(amount > 0 && amount < 100_000_000)) return NextResponse.json({ error: 'Enter a valid amount.' }, { status: 400, headers: noStore });
    patch.amount = amount;
  }
  if (!Object.keys(patch).length) return NextResponse.json({ error: 'Nothing to change.' }, { status: 400, headers: noStore });

  const { data, error } = await supabase.from('expense_entries').update(patch).eq('id', id).select('id,bill_id,item,amount,kind,category,spent_on').maybeSingle();
  if (error || !data) return NextResponse.json({ error: 'Not found.' }, { status: 404, headers: noStore });
  return NextResponse.json({ entry: toEntry(data), month: await monthTotals(supabase, user.id) }, { headers: noStore });
}

/** DELETE /api/expenses/entries/:id: remove one item (and its bill when it was the last item) */
export async function DELETE(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!UUID.test(id)) return NextResponse.json({ error: 'Not found.' }, { status: 404, headers: noStore });
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: 'Please log in again.' }, { status: 401, headers: noStore });
  const { data: row } = await supabase.from('expense_entries').delete().eq('id', id).select('bill_id').maybeSingle();
  if (!row) return NextResponse.json({ error: 'Not found.' }, { status: 404, headers: noStore });
  const { count } = await supabase.from('expense_entries').select('id', { count: 'exact', head: true }).eq('bill_id', row.bill_id);
  if (!count) await supabase.from('expense_bills').delete().eq('id', row.bill_id);
  return NextResponse.json({ ok: true, billRemoved: !count, month: await monthTotals(supabase, user.id) }, { headers: noStore });
}
