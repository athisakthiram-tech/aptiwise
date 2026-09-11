/* oxlint-disable typescript/no-floating-promises */
import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
import { filterLeads } from '../lib/lead-search.ts';

const leads = [
  { name: 'Priya Nair', phone: '+91 98765 43210' },
  { name: 'Arun Kumar', phone: '9123456780' },
];
test('matches names without case sensitivity and trims search', () => {
  assert.deepEqual(filterLeads(leads, '  PRIYA '), [leads[0]]);
  assert.deepEqual(filterLeads(leads, 'kumar'), [leads[1]]);
});
test('matches phone substrings and ignores phone formatting', () => {
  assert.deepEqual(filterLeads(leads, '9876543210'), [leads[0]]);
  assert.deepEqual(filterLeads(leads, '98765-43210'), [leads[0]]);
  assert.deepEqual(filterLeads(leads, '56780'), [leads[1]]);
});
test('clearing search restores all leads without changing their order', () => {
  assert.equal(filterLeads(leads, '  '), leads);
  assert.deepEqual(
    leads.map((lead) => lead.name),
    ['Priya Nair', 'Arun Kumar'],
  );
});
test('unmatched and empty datasets return no results; punctuation is literal', () => {
  assert.deepEqual(filterLeads(leads, 'missing'), []);
  assert.deepEqual(filterLeads([], 'Priya'), []);
  assert.deepEqual(filterLeads(leads, '.*'), []);
  assert.deepEqual(filterLeads(leads, 'person123'), []);
});
test('page retains advisor-scoped query and input is connected to result filtering', () => {
  const page = readFileSync('app/leads/page.tsx', 'utf8');
  const component = readFileSync('components/lead-search.tsx', 'utf8');
  assert.match(page, /\.eq\('advisor_id', user.id\)/);
  assert.match(page, /<LeadSearch leads=\{leads\}/);
  assert.match(component, /onChange=\{.*setSearch/);
  assert.match(component, /filterLeads\(leads, search\)/);
  assert.match(component, /No leads match your search/);
});
