/* oxlint-disable typescript/no-floating-promises */
import assert from 'node:assert/strict';
import test from 'node:test';
import { registerHooks } from 'node:module';
import type { AnalyticsData } from '../lib/product-analytics.ts';
registerHooks({ resolve(specifier, context, nextResolve) {
  return specifier === 'server-only' ? { url: 'data:text/javascript,export{}', shortCircuit: true } : nextResolve(specifier, context);
} });
const { calculateAnalytics, analyticsWindows, istDay } = await import('../lib/product-analytics.ts');
const now = new Date('2026-09-15T06:00:00Z');
const old = '2026-01-01T00:00:00Z';
function fixture(): AnalyticsData {
  return { profiles: ['a', 'b', 'c', 'd'].map((id) => ({ id, created_at: old })), leads: [], activities: [], subscriptions: [], payments: [] };
}
test('IST boundaries and daily trends cross UTC midnight correctly', () => {
  assert.equal(new Date(analyticsWindows(now).today).toISOString(), '2026-09-14T18:30:00.000Z');
  assert.equal(new Date(analyticsWindows(now).sevenDays).toISOString(), '2026-09-08T18:30:00.000Z');
  assert.equal(istDay(new Date('2026-09-14T18:30:00Z')), '2026-09-15');
  const d = fixture();
  d.profiles[0].created_at = '2026-09-14T18:30:00Z';
  const m = calculateAnalytics(d, new Set(), now);
  assert.equal(m.trends.length, 30);
  assert.equal(m.trends.at(-1)?.registrations, 1);
});
test('lead thresholds and exclusions use retained advisor rows', () => {
  const d = fixture();
  for (const [advisor, count] of [['a', 1], ['b', 5], ['c', 10]] as const) {
    for (let i = 0; i < count; i++) d.leads.push({ id: `${advisor}${i}`, advisor_id: advisor, created_at: old, updated_at: old, next_follow_up: null });
  }
  const m = calculateAnalytics(d, new Set(), now);
  assert.deepEqual([m.registered, m.oneLead, m.fiveLeads, m.tenLeads, m.totalLeads], [4, 3, 2, 1, 16]);
  assert.equal(calculateAnalytics(d, new Set(['c']), now).totalLeads, 6);
});
test('recorded active unions lead creation, update and activities without double counting', () => {
  const d = fixture();
  d.leads = [
    { id: '1', advisor_id: 'a', created_at: now.toISOString(), updated_at: now.toISOString(), next_follow_up: null },
    { id: '2', advisor_id: 'b', created_at: old, updated_at: '2026-09-10T00:00:00Z', next_follow_up: null },
  ];
  d.activities = [
    { id: '1', advisor_id: 'a', created_at: now.toISOString() },
    { id: '2', advisor_id: 'c', created_at: '2026-08-20T00:00:00Z' },
    { id: '3', advisor_id: 'd', created_at: '2026-10-01T00:00:00Z' },
  ];
  const m = calculateAnalytics(d, new Set(), now);
  assert.deepEqual([m.activeToday, m.activeSevenDays, m.activeThirtyDays], [1, 2, 3]);
  assert.equal(m.leadsToday, 1);
});
test('current paid requires production provenance; plans and expiry counted correctly', () => {
  const d = fixture();
  const end = '2026-10-15T00:00:00Z';
  d.subscriptions = ['a', 'b', 'c', 'd'].map((id) => ({ advisor_id: id, plan: id === 'b' ? 'YEARLY' : 'MONTHLY', status: 'ACTIVE', current_period_end: end, provider: 'CASHFREE', provider_subscription_id: id }));
  d.payments = ['a', 'b', 'c', 'd'].map((id) => ({ id, advisor_id: id, environment: id === 'c' ? 'SANDBOX' : 'PRODUCTION', payment_status: id === 'd' ? 'FAILED' : 'SUCCESS', entitlement_applied: true, payment_amount: id === 'b' ? 499 : 49, payment_currency: 'INR', merchant_order_id: id, period_end: end }));
  let m = calculateAnalytics(d, new Set(), now);
  assert.deepEqual([m.paid, m.monthly, m.yearly, m.payers, m.adoptionPercent], [2, 1, 1, 2, 50]);
  d.subscriptions[0].current_period_end = old;
  m = calculateAnalytics(d, new Set(), now);
  assert.equal(m.paid, 1);
  assert.equal(m.payers, 2);
});
test('wrong binding, amount, currency and unapplied outcomes cannot count as current paid', () => {
  const d = fixture();
  const end = '2026-10-15T00:00:00Z';
  d.subscriptions = [{ advisor_id: 'a', plan: 'MONTHLY', status: 'ACTIVE', current_period_end: end, provider: 'CASHFREE', provider_subscription_id: 'order' }];
  const p = { id: '1', advisor_id: 'a', environment: 'PRODUCTION', payment_status: 'SUCCESS', entitlement_applied: true, payment_amount: 49, payment_currency: 'INR', merchant_order_id: 'order', period_end: end };
  for (const override of [{ advisor_id: 'b' }, { merchant_order_id: 'wrong' }, { payment_amount: 1 }, { payment_currency: 'USD' }, { entitlement_applied: false }, { payment_status: 'PENDING' }]) {
    d.payments = [{ ...p, ...override }];
    assert.equal(calculateAnalytics(d, new Set(), now).paid, 0);
  }
});
test('follow-up counts use current dates and empty denominator is safe', () => {
  const d = fixture();
  d.leads = [old, now.toISOString(), null].map((time, i) => ({ id: String(i), advisor_id: 'a', created_at: old, updated_at: old, next_follow_up: time }));
  const m = calculateAnalytics(d, new Set(), now);
  assert.deepEqual([m.upcoming, m.overdue], [1, 1]);
  assert.equal(calculateAnalytics(d, new Set(['a', 'b', 'c', 'd']), now).adoptionPercent, 0);
});
