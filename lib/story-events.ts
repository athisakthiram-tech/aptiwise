/**
 * Policy Story usage events: validation for POST /api/story/event.
 * Only fixed values are accepted, so the table never holds customer data or free text.
 */

export const STORY_EVENTS = ['played', 'video_made', 'shared', 'downloaded'] as const;
const GOALS = ['edu', 'marriage', 'retire', 'home', 'family'] as const;
const LANGS = ['ta', 'en'] as const;
const VOICES = ['off', 'male', 'female'] as const;
const MUSIC = ['gentle', 'festive', 'file', 'off'] as const;

export type StoryEvent = {
  event: (typeof STORY_EVENTS)[number];
  goal: (typeof GOALS)[number] | null;
  lang: (typeof LANGS)[number] | null;
  voice: (typeof VOICES)[number] | null;
  music: (typeof MUSIC)[number] | null;
};

function pick<T extends readonly string[]>(list: T, value: unknown): T[number] | null {
  return typeof value === 'string' && (list as readonly string[]).includes(value) ? (value as T[number]) : null;
}

/** Returns the cleaned event, or null when the body is not a valid story event. */
export function parseStoryEvent(body: unknown): StoryEvent | null {
  if (!body || typeof body !== 'object') return null;
  const raw = body as Record<string, unknown>;
  const event = pick(STORY_EVENTS, raw.event);
  if (!event) return null;
  return {
    event,
    goal: pick(GOALS, raw.goal),
    lang: pick(LANGS, raw.lang),
    voice: pick(VOICES, raw.voice),
    music: pick(MUSIC, raw.music),
  };
}
