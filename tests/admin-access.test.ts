/* oxlint-disable typescript/no-floating-promises */
import assert from 'node:assert/strict';
import test from 'node:test';
import { registerHooks } from 'node:module';
import { readFileSync } from 'node:fs';

// Node tests exercise server logic; production retains the server-only import guard.
registerHooks({ resolve(specifier, context, nextResolve) {
  return specifier === 'server-only' ? { url: 'data:text/javascript,export{}', shortCircuit: true } : nextResolve(specifier, context);
} });
const { isOwner, analyticsExclusions } = await import('../lib/admin-access.ts');
const owner = '00000000-0000-4000-8000-000000000001';
const other = '00000000-0000-4000-8000-000000000002';
const auth = (id: string | null, error: unknown = null) => ({ getUser: async () => ({ data: { user: id ? { id } : null }, error }) });

test('verified owner allowed', async () => { assert.equal(await isOwner(auth(owner), owner), true); });
test('normal advisor and anonymous denied', async () => {
  assert.equal(await isOwner(auth(other), owner), false);
  assert.equal(await isOwner(auth(null), owner), false);
});
test('missing or malformed owner configuration fails closed', async () => {
  assert.equal(await isOwner(auth(owner), ''), false);
  assert.equal(await isOwner(auth(owner), 'not-a-uuid'), false);
});
test('Auth errors fail closed', async () => {
  assert.equal(await isOwner(auth(owner, new Error('unavailable')), owner), false);
  assert.equal(await isOwner({ getUser: async () => { throw new Error('offline'); } }, owner), false);
});
test('exclusions require explicit valid configuration', () => {
  assert.throws(() => analyticsExclusions(undefined));
  assert.throws(() => analyticsExclusions('email@example.com'));
  assert.equal(analyticsExclusions('').size, 0);
  assert.deepEqual([...analyticsExclusions(`${owner}, ${other},${owner}`)], [owner, other]);
});
test('page authorizes before privileged client and disables caching', () => {
  const page = readFileSync(new URL('../app/admin/analytics/page.tsx', import.meta.url), 'utf8');
  assert.ok(page.indexOf('await isOwner(session.auth)') < page.indexOf('loadAnalytics(createAdminClient()'));
  assert.match(page, /if \(!\(await isOwner\(session.auth\)\)\) notFound\(\)/);
  assert.match(page, /force-dynamic/);
  assert.match(page, /force-no-store/);
  assert.match(page, /fetchCache = 'force-no-store'/);
});
