/* oxlint-disable typescript/no-floating-promises */
import assert from 'node:assert/strict';
import test from 'node:test';
import {
  dateTimeFormatter,
  displayTimeZone,
  timeFormatter,
  followUpInputValue,
  parseFollowUpInput,
  quickFollowUpInput,
} from '../lib/formatters.ts';

test('IST follow-up input stores UTC and displays the intended time', () => {
  const saved = parseFollowUpInput('2026-09-14T15:00');
  assert.equal(saved.toISOString(), '2026-09-14T09:30:00.000Z');
  assert.equal(dateTimeFormatter.format(saved), '14 Sept 2026, 3:00 pm');
});

test('editing a stored follow-up preserves its IST wall clock', () => {
  const stored = '2026-09-14T09:30:00.000Z';
  const input = followUpInputValue(new Date(stored));
  assert.equal(input, '2026-09-14T15:00');
  assert.equal(parseFollowUpInput(input).toISOString(), stored);
});

test('near-midnight IST input round trips across UTC date boundary', () => {
  const saved = parseFollowUpInput('2026-09-14T00:15');
  assert.equal(saved.toISOString(), '2026-09-13T18:45:00.000Z');
  assert.equal(followUpInputValue(saved), '2026-09-14T00:15');
});

test('quick follow-up uses the IST calendar near midnight', () => {
  assert.equal(quickFollowUpInput(new Date('2026-09-13T20:00:00Z'), 0, 1), '2026-09-15T10:00');
});

test('invalid and timezone-bearing wall clock inputs are rejected', () => {
  for (const input of ['2026-02-30T10:00', '2026-09-14T24:00', '2026-09-14T15:00Z', 'invalid']) {
    assert.ok(Number.isNaN(parseFollowUpInput(input).getTime()));
  }
});

test('formats a UTC morning timestamp in India Standard Time', () => {
  assert.equal(displayTimeZone, 'Asia/Kolkata');
  assert.equal(
    dateTimeFormatter.format(new Date('2026-09-05T02:30:00Z')),
    '5 Sept 2026, 8:00 am',
  );
});

test('moves a late UTC timestamp to the next IST calendar date', () => {
  assert.equal(
    dateTimeFormatter.format(new Date('2026-09-05T20:30:00Z')),
    '6 Sept 2026, 2:00 am',
  );
});

test('shared date and time formatters use the same IST instant', () => {
  const timestamp = new Date('2026-09-05T02:30:00Z');
  assert.match(dateTimeFormatter.format(timestamp), /8:00 am$/);
  assert.equal(timeFormatter.format(timestamp), '8:00 am');
});
