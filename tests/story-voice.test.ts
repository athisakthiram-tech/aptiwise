/* oxlint-disable typescript/no-floating-promises */
import assert from 'node:assert/strict';
import test from 'node:test';
import {
  parseStoryVoiceRequest,
  StoryVoiceInputError,
  synthesizeStoryVoice,
  STORY_VOICE_LIMITS,
} from '../lib/story-voice.ts';

test('accepts a normal Tamil story and tidies whitespace', () => {
  const parsed = parseStoryVoiceRequest({
    lines: ['  இவர் ரவி.  ', 'ஒரு நாளைக்கு\n82 ரூபாய்.'],
    lang: 'ta',
    gender: 'female',
  });
  assert.deepEqual(parsed, {
    lines: ['இவர் ரவி.', 'ஒரு நாளைக்கு 82 ரூபாய்.'],
    lang: 'ta',
    gender: 'female',
  });
});

test('rejects unsupported language, voice and malformed lines', () => {
  const bad = [
    null,
    { lines: ['Hi'], lang: 'hi', gender: 'female' },
    { lines: ['Hi'], lang: 'en', gender: 'robot' },
    { lines: [], lang: 'en', gender: 'male' },
    { lines: 'Hi', lang: 'en', gender: 'male' },
    { lines: [42], lang: 'en', gender: 'male' },
    { lines: ['   '], lang: 'en', gender: 'male' },
  ];
  for (const body of bad) {
    assert.throws(() => parseStoryVoiceRequest(body), StoryVoiceInputError);
  }
});

test('enforces length limits so one request cannot use up the free tier', () => {
  const long = 'a'.repeat(STORY_VOICE_LIMITS.maxLineChars + 1);
  assert.throws(() => parseStoryVoiceRequest({ lines: [long], lang: 'en', gender: 'male' }), StoryVoiceInputError);
  const many = Array.from({ length: STORY_VOICE_LIMITS.maxLines + 1 }, () => 'Hello.');
  assert.throws(() => parseStoryVoiceRequest({ lines: many, lang: 'en', gender: 'male' }), StoryVoiceInputError);
  const heavy = Array.from({ length: 6 }, () => 'b'.repeat(390));
  assert.throws(() => parseStoryVoiceRequest({ lines: heavy, lang: 'en', gender: 'male' }), StoryVoiceInputError);
});

test('calls Sarvam once per line with the right voice and keeps order', async () => {
  const calls: { url: string; headers: Record<string, string>; body: Record<string, unknown> }[] = [];
  const fakeFetch = async (url: string, init: RequestInit) => {
    const body = JSON.parse(init.body as string) as Record<string, unknown>;
    calls.push({ url, headers: init.headers as Record<string, string>, body });
    return new Response(JSON.stringify({ request_id: 'r1', audios: [`mp3:${body.text as string}`] }), { status: 200 });
  };
  const clips = await synthesizeStoryVoice(
    { lines: ['One.', 'Two.'], lang: 'ta', gender: 'male' },
    'test-key',
    fakeFetch,
  );
  assert.deepEqual(clips, ['mp3:One.', 'mp3:Two.']);
  assert.equal(calls.length, 2);
  assert.equal(calls[0].url, 'https://api.sarvam.ai/text-to-speech');
  assert.equal(calls[0].headers['api-subscription-key'], 'test-key');
  assert.equal(calls[0].body.language_code, 'ta-IN');
  assert.equal(calls[0].body.model, 'bulbul:v4-flash');
  assert.equal(calls[0].body.speaker, 'gokul_ta_narration');
  assert.equal(calls[0].body.output_audio_codec, 'mp3');
});

test('female Tamil and English voices use Bulbul v3 speakers', async () => {
  const seen: Record<string, unknown>[] = [];
  const fakeFetch = async (_url: string, init: RequestInit) => {
    seen.push(JSON.parse(init.body as string) as Record<string, unknown>);
    return new Response(JSON.stringify({ audios: ['x'] }), { status: 200 });
  };
  await synthesizeStoryVoice({ lines: ['A.'], lang: 'ta', gender: 'female' }, 'k', fakeFetch);
  await synthesizeStoryVoice({ lines: ['A.'], lang: 'en', gender: 'male' }, 'k', fakeFetch);
  assert.deepEqual([seen[0].model, seen[0].speaker], ['bulbul:v3', 'kavitha']);
  assert.deepEqual([seen[1].model, seen[1].speaker, seen[1].language_code], ['bulbul:v3', 'aditya', 'en-IN']);
});

test('surfaces a provider error instead of returning silent clips', async () => {
  const failing = async () => new Response('quota', { status: 429 });
  await assert.rejects(
    synthesizeStoryVoice({ lines: ['Hi.'], lang: 'en', gender: 'female' }, 'k', failing),
    /status 429/,
  );
});
