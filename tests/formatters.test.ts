/* oxlint-disable typescript/no-floating-promises */
import assert from 'node:assert/strict';
import test from 'node:test';
import {
  dateTimeFormatter,
  displayTimeZone,
  timeFormatter,
} from '../lib/formatters.ts';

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
