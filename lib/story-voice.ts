/**
 * Policy Story voice-over: request validation and the Google Cloud Text-to-Speech call.
 * The API key stays on the server (GOOGLE_TTS_API_KEY); the browser only sends the
 * caption lines and gets MP3 clips back, one per scene.
 */

export type StoryVoiceLang = 'ta' | 'en';
export type StoryVoiceGender = 'female' | 'male';

export type StoryVoiceRequest = {
  lines: string[];
  lang: StoryVoiceLang;
  gender: StoryVoiceGender;
};

// WaveNet voices: natural, and covered by Google's free monthly WaveNet characters.
export const STORY_VOICES: Record<StoryVoiceLang, Record<StoryVoiceGender, string>> = {
  ta: { female: 'ta-IN-Wavenet-A', male: 'ta-IN-Wavenet-B' },
  en: { female: 'en-IN-Wavenet-A', male: 'en-IN-Wavenet-B' },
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

/** Synthesises one MP3 clip per line. Returns base64 strings in the same order. */
export async function synthesizeStoryVoice(
  request: StoryVoiceRequest,
  apiKey: string,
  fetchImpl: FetchLike = fetch,
): Promise<string[]> {
  const voiceName = STORY_VOICES[request.lang][request.gender];
  const languageCode = request.lang === 'ta' ? 'ta-IN' : 'en-IN';
  const endpoint = `https://texttospeech.googleapis.com/v1/text:synthesize?key=${encodeURIComponent(apiKey)}`;
  return Promise.all(
    request.lines.map(async (text) => {
      const response = await fetchImpl(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          input: { text },
          voice: { languageCode, name: voiceName },
          audioConfig: { audioEncoding: 'MP3', speakingRate: 1.0, sampleRateHertz: 24000 },
        }),
      });
      if (!response.ok) {
        throw new Error(`Text-to-Speech request failed with status ${response.status}.`);
      }
      const data = (await response.json()) as { audioContent?: string };
      if (!data.audioContent) throw new Error('Text-to-Speech returned no audio.');
      return data.audioContent;
    }),
  );
}
