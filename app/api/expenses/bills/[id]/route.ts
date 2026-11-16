import { NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { summarize } from '@/lib/expenses/chat';
import { periodRange } from '@/lib/expenses/parse';
import { supabaseStore } from '@/lib/expenses/store';

export const dynamic = 'force-dynamic';
const noStore = { 'Cache-Control': 'private, no-store' };
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** DELETE /api/expenses/bills/:id: remove a whole saved bill and its items */
export async function DELETE(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!UUID.test(id)) return NextResponse.json({ error: 'Not found.' }, { status: 404, headers: noStore });
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: 'Please log in again.' }, { status: 401, headers: noStore });
  const { data } = await supabase.from('expense_bills').delete().eq('id', id).select('id').maybeSingle();
  if (!data) return NextResponse.json({ error: 'Not found.' }, { status: 404, headers: noStore });
  const range = periodRange('month');
  const s = summarize(await supabaseStore(supabase, user.id).entriesBetween(range.from, range.to).catch(() => []), 'month', null, new Date());
  return NextResponse.json({ ok: true, month: { spent: s.spent, received: s.received } }, { headers: noStore });
}
