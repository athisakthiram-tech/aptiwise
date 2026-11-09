/**
 * Policy Story voice-over: request validation and the Sarvam AI text-to-speech call.
 * The API key stays on the server (SARVAM_API_KEY); the browser only sends the
 * caption lines and gets MP3 clips back, one per scene.
 *
 * Sarvam is an Indian provider with natural Tamil voices, free starting credits and
 * low per-character prices (https://docs.sarvam.ai/api-reference-docs/pricing).
 */

export type StoryVoiceLang = 'ta' | 'en';
export type StoryVoiceGender = 'female' | 'male';

export type StoryVoiceRequest = {
  lines: string[];
  lang: StoryVoiceLang;
  gender: StoryVoiceGender;
};

type SarvamVoice = { model: 'bulbul:v4-flash' | 'bulbul:v3'; speaker: string };

// Tamil male uses the cheapest model's Tamil narration voice (about Rs 1 per 1,000 characters).
// Bulbul v4 Flash has no female Tamil voice, so female and English voices use Bulbul v3.
export const STORY_VOICES: Record<StoryVoiceLang, Record<StoryVoiceGender, SarvamVoice>> = {
  ta: {
    male: { model: 'bulbul:v4-flash', speaker: 'gokul_ta_narration' },
    female: { model: 'bulbul:v3', speaker: 'kavitha' },
  },
  en: {
    male: { model: 'bulbul:v3', speaker: 'aditya' },
    female: { model: 'bulbul:v3', speaker: 'priya' },
  },
};

export const STORY_VOICE_LIMITS = {
  maxLines: 8,
  maxLineChars: 400,
  maxTotalChars: 2000,
} as const;

export class StoryVoiceInputError extends Error {}

/** Checks and normalises the browser's request body. Throws StoryVoiceInputError. */
export function parseStoryVoiceRequest(body: unknown): StoryVoiceRequest {
  if (!body || typeof body !== 'object') throw new StoryVoiceInputError('Invalid request.');
  const { lines, lang, gender } = body as Record<string, unknown>;
  if (lang !== 'ta' && lang !== 'en') throw new StoryVoiceInputError('Unsupported language.');
  if (gender !== 'female' && gender !== 'male') throw new StoryVoiceInputError('Unsupported voice.');
  if (!Array.isArray(lines) || lines.length === 0 || lines.length > STORY_VOICE_LIMITS.maxLines) {
    throw new StoryVoiceInputError('Invalid story lines.');
  }
  const clean = lines.map((line) => {
    if (typeof line !== 'string') throw new StoryVoiceInputError('Invalid story lines.');
    const text = line.replace(/\s+/g, ' ').trim();
    if (!text || text.length > STORY_VOICE_LIMITS.maxLineChars) {
      throw new StoryVoiceInputError('A story line is empty or too long.');
    }
    return text;
  });
  const total = clean.reduce((sum, line) => sum + line.length, 0);
  if (total > STORY_VOICE_LIMITS.maxTotalChars) throw new StoryVoiceInputError('The story is too long for voice-over.');
  return { lines: clean, lang, gender };
}

type FetchLike = (input: string, init: RequestInit) => Promise<Response>;

export const SARVAM_TTS_URL = 'https://api.sarvam.ai/text-to-speech';

/** Synthesises one MP3 clip per line. Returns base64 strings in the same order. */
export async function synthesizeStoryVoice(
  request: StoryVoiceRequest,
  apiKey: string,
  fetchImpl: FetchLike = fetch,
): Promise<string[]> {
  const voice = STORY_VOICES[request.lang][request.gender];
  const languageCode = request.lang === 'ta' ? 'ta-IN' : 'en-IN';
  return Promise.all(
    request.lines.map(async (text) => {
      const response = await fetchImpl(SARVAM_TTS_URL, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'api-subscription-key': apiKey },
        body: JSON.stringify({
          text,
          language_code: languageCode,
          model: voice.model,
          speaker: voice.speaker,
          pace: 1,
          speech_sample_rate: 24000,
          output_audio_codec: 'mp3',
        }),
      });
      if (!response.ok) {
        throw new Error(`Text-to-speech request failed with status ${response.status}.`);
      }
      const data = (await response.json()) as { audios?: string[] };
      const clip = data.audios?.join('');
      if (!clip) throw new Error('Text-to-speech returned no audio.');
      return clip;
    }),
  );
}
