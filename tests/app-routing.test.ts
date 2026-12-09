/* oxlint-disable typescript/no-floating-promises */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { afterLogin, appForPath, safeNext } from '../lib/app-routing.ts';

test('only the two app homes are allowed after login (no open redirects)', () => {
  assert.equal(safeNext('/expenses'), '/expenses');
  assert.equal(safeNext('/dashboard'), '/dashboard');
  for (const bad of ['https://evil.example', '//evil.example', '/admin/analytics', '/expenses/../admin', '', null, 42]) assert.equal(safeNext(bad), null);
});

test('after login: requested app, else last used app, else the insurance app', () => {
  assert.equal(afterLogin('/dashboard', 'money'), '/dashboard');
  assert.equal(afterLogin(null, 'agent'), '/dashboard');
  assert.equal(afterLogin(null, 'money'), '/expenses');
  assert.equal(afterLogin('https://evil.example', undefined), '/dashboard');
  assert.equal(afterLogin(null, undefined), '/dashboard');
  assert.equal(afterLogin('/expenses', undefined), '/expenses');
});

test('which app a page belongs to', () => {
  assert.equal(appForPath('/expenses'), 'money');
  assert.equal(appForPath('/dashboard'), 'agent');
  assert.equal(appForPath('/leads/123'), 'agent');
  assert.equal(appForPath('/follow-ups'), 'agent');
  assert.equal(appForPath('/login'), null);
  assert.equal(appForPath('/leadsx'), null);
});

test('insurance pages send logged-out agents back to the agent app; the agents\' phone app still opens /dashboard', () => {
  const auth = readFileSync(new URL('../lib/auth.ts', import.meta.url), 'utf8');
  assert.match(auth, /redirect\('\/login\?next=\/dashboard'\)/);
  const manifest = JSON.parse(readFileSync(new URL('../public/manifest.webmanifest', import.meta.url), 'utf8'));
  assert.equal(manifest.start_url, '/dashboard');
  const money = JSON.parse(readFileSync(new URL('../public/money.webmanifest', import.meta.url), 'utf8'));
  assert.equal(money.start_url, '/expenses');
  assert.notEqual(money.id, manifest.id);
});

test('aptiwise.org opens the insurance client management app; the expense tracker landing page is at /money', () => {
  const home = readFileSync(new URL('../app/page.tsx', import.meta.url), 'utf8');
  assert.match(home, /from '\.\/agent\/page'/);
  const money = readFileSync(new URL('../app/money/page.tsx', import.meta.url), 'utf8');
  assert.match(money, /canonical: '\/money'/);
});

test('the homepage is about lead follow-ups, with no story video maker', () => {
  const page = readFileSync(new URL('../app/agent/page.tsx', import.meta.url), 'utf8');
  assert.doesNotMatch(page, /StoryDemo|story-demo|\/story\/maker|35-second story/);
  assert.match(page, /Never miss a follow-up/);
});
