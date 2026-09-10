/* oxlint-disable typescript/no-floating-promises */

import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';

import {
  ageFromDob,
  todayInIndia,
  optionalLeadSchema,
  optionalLeadFormValues,
  optionalLeadValues,
} from '../lib/lead-details.ts';

test('all optional fields accept legacy/blank forms as null', () => {
  const value = optionalLeadSchema.parse(
    optionalLeadFormValues(new FormData()),
  );

  assert.ok(Object.values(value).every((v) => v === null));

  assert.equal(
    optionalLeadSchema.parse({
      address: '  ',
      family_size: '',
      monthly_income: '',
    }).address,
    null,
  );
});

test('valid details roundtrip to the write payload, including multiline policies and zero income', () => {
  const form = new FormData();

  Object.entries({
    date_of_birth: '1990-02-28',
    address: '  Chennai  ',
    family_size: '4',
    monthly_income: '499000.50',
    previous_lic_policies: 'Policy A\nPolicy B',
    other_policies: 'Health',
  }).forEach(([k, v]) => form.set(k, v));

  const value = optionalLeadValues(
    optionalLeadSchema.parse(optionalLeadFormValues(form)),
  );

  assert.deepEqual(value, {
  date_of_birth: '1990-02-28',
  address: 'Chennai',
  occupation: null,
  family_size: 4,
  monthly_income: 499000.5,
  previous_lic_policies: 'Policy A\nPolicy B',
  other_policies: 'Health',
});

  assert.equal(
    optionalLeadSchema.parse({ monthly_income: '0' }).monthly_income,
    0,
  );
});

test('family size rejects zero, negatives, fractions, overflow and non-numeric input', () => {
  for (const family_size of [
    '0',
    '-1',
    '1.5',
    '2147483648',
    'abc',
    'Infinity',
  ]) {
    assert.equal(
      optionalLeadSchema.safeParse({ family_size }).success,
      false,
    );
  }
});

test('income rejects negative, non-finite, excess precision and overflow', () => {
  for (const monthly_income of [
    '-1',
    'NaN',
    'Infinity',
    '49.001',
    '1000000000000',
    '1e3',
  ]) {
    assert.equal(
      optionalLeadSchema.safeParse({ monthly_income }).success,
      false,
    );
  }
});

test('DOB rejects impossible and future dates, accepts leap date', () => {
  for (const date_of_birth of [
    '2023-02-29',
    '2020-13-01',
    '2999-01-01',
    'not a date',
  ]) {
    assert.equal(
      optionalLeadSchema.safeParse({ date_of_birth }).success,
      false,
    );
  }

  assert.equal(
    optionalLeadSchema.safeParse({
      date_of_birth: '2000-02-29',
    }).success,
    true,
  );
});

test('age is derived before/on birthday and never stored', () => {
  assert.equal(ageFromDob('2000-09-08', '2026-09-07'), 25);
  assert.equal(ageFromDob('2000-09-08', '2026-09-08'), 26);
  assert.equal(ageFromDob('2000-02-29', '2025-02-28'), 24);
  assert.equal(ageFromDob('2000-02-29', '2025-03-01'), 25);
  assert.equal(ageFromDob(null), null);
  assert.equal(ageFromDob('2999-01-01'), null);

  assert.equal(
    todayInIndia(new Date('2026-09-07T20:00:00Z')),
    '2026-09-08',
  );

  assert.equal('age' in optionalLeadSchema.shape, false);
});

test('text is bounded and supplied empty fields clear saved values', () => {
  assert.equal(
    optionalLeadSchema.safeParse({
      address: 'a'.repeat(5001),
    }).success,
    false,
  );

  assert.equal(
    optionalLeadSchema.parse({
      previous_lic_policies: '',
    }).previous_lic_policies,
    null,
  );
});

test('both server writes use validated optional values and retain advisor scoping', () => {
  const source = readFileSync('app/actions/leads.ts', 'utf8');

  assert.equal(
    source.match(/\.\.\.optionalLeadValues\(parsed\.data\)/g)?.length,
    2,
  );

  assert.equal(
    source.match(/\.\.\.optionalLeadFormValues\(formData\)/g)?.length,
    2,
  );

  assert.match(
    source,
    /\.eq\('advisor_id', user\.id\)/,
  );
});

test('migration is additive, nullable, and does not change RLS or quota', () => {
  const sql = readFileSync(
    'supabase/migrations/202609070001_optional_lead_details.sql',
    'utf8',
  );

  assert.equal(sql.match(/add column/g)?.length, 6);

  assert.doesNotMatch(
    sql,
    /\b(drop|truncate|delete|update|policy|trigger|grant|revoke)\b/i,
  );

  assert.doesNotMatch(sql, /not null/i);
});