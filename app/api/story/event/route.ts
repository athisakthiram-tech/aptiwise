import { NextResponse } from 'next/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { createClient } from '@/lib/supabase/server';
import { parseStoryEvent } from '@/lib/story-events';

export const dynamic = 'force-dynamic';

const noStore = { 'Cache-Control': 'private, no-store' };

/**
 * POST /api/story/event
 * Body: { event: 'played' | 'video_made' | 'shared' | 'downloaded', goal?, lang?, voice?, music? }
 * Records one Policy Story usage event for the owner's analytics. The agent is taken from the
 * login session (never from the body); visitors who are not logged in are stored without an agent.
 * Tracking must never get in the way of making a story, so failures still answer 202.
 */
export async function POST(request: Request) {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: 'Invalid request.' }, { status: 400, headers: noStore });
  }
  const event = parseStoryEvent(body);
  if (!event) {
    return NextResponse.json({ error: 'Invalid story event.' }, { status: 400, headers: noStore });
  }

  try {
    const supabase = await createClient();
    const { data } = await supabase.auth.getUser();
    const admin = createAdminClient();
    const { error } = await admin
      .from('story_events')
      .insert({ ...event, advisor_id: data.user?.id ?? null });
    if (error) console.error('Story event not recorded', error.message);
  } catch (error) {
    console.error('Story event not recorded', error instanceof Error ? error.message : error);
  }
  return new NextResponse(null, { status: 202, headers: noStore });
}
