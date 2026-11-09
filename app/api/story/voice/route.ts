import { NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import {
  parseStoryVoiceRequest,
  StoryVoiceInputError,
  synthesizeStoryVoice,
} from '@/lib/story-voice';

export const dynamic = 'force-dynamic';

const noStore = { 'Cache-Control': 'private, no-store' };

/**
 * POST /api/story/voice
 * Body: { lines: string[], lang: 'ta' | 'en', gender: 'female' | 'male' }
 * Returns: { clips: string[] } (base64 MP3, one per line). Logged-in advisors only.
 */
export async function POST(request: Request) {
  const supabase = await createClient();
  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();
  if (authError || !user) {
    return NextResponse.json(
      { error: 'Log in to AptiWise to add voice-over.', code: 'login_required' },
      { status: 401, headers: noStore },
    );
  }

  const apiKey = process.env.GOOGLE_TTS_API_KEY?.trim();
  if (!apiKey) {
    return NextResponse.json(
      { error: 'Voice-over is not set up yet.', code: 'not_configured' },
      { status: 503, headers: noStore },
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: 'Invalid request.' }, { status: 400, headers: noStore });
  }

  try {
    const voiceRequest = parseStoryVoiceRequest(body);
    const clips = await synthesizeStoryVoice(voiceRequest, apiKey);
    return NextResponse.json({ clips }, { headers: noStore });
  } catch (error) {
    if (error instanceof StoryVoiceInputError) {
      return NextResponse.json({ error: error.message }, { status: 400, headers: noStore });
    }
    console.error('Story voice-over failed', error instanceof Error ? error.message : error);
    return NextResponse.json(
      { error: 'Voice-over is temporarily unavailable. Please try again.', code: 'upstream' },
      { status: 502, headers: noStore },
    );
  }
}
