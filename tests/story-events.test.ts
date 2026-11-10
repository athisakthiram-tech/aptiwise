/* oxlint-disable typescript/no-floating-promises */
import assert from 'node:assert/strict';
import test from 'node:test';
import { parseStoryEvent } from '../lib/story-events.ts';

test('accepts each story event with its settings', () => {
  for (const event of ['played', 'video_made', 'shared', 'downloaded']) {
    assert.deepEqual(parseStoryEvent({ event, goal: 'edu', lang: 'ta', voice: 'male', music: 'gentle' }), {
      event,
      goal: 'edu',
      lang: 'ta',
      voice: 'male',
      music: 'gentle',
    });
  }
});

test('rejects unknown or missing events', () => {
  for (const body of [null, 'played', {}, { event: 'deleted' }, { event: 42 }]) {
    assert.equal(parseStoryEvent(body), null);
  }
});

test('drops unknown settings and never passes customer data through', () => {
  const parsed = parseStoryEvent({
    event: 'video_made',
    goal: 'yacht',
    lang: 'fr',
    voice: 'robot',
    music: 'x',
    customer: 'Ravi Kumar',
    sumAssured: 1000000,
    advisor_id: '00000000-0000-4000-8000-000000000000',
  });
  assert.deepEqual(parsed, { event: 'video_made', goal: null, lang: null, voice: null, music: null });
});
