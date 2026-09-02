/* oxlint-disable typescript/no-floating-promises -- node:test registers promise-returning callbacks at module scope. */
import assert from 'node:assert/strict';
import test from 'node:test';
import { validateSubscriptionCheckoutRequest } from '../lib/cashfree/checkout.ts';
import { getTrustedCashfreePlan } from '../lib/cashfree/plans.ts';
import { getEarliestCashfreeFirstChargeTime } from '../lib/cashfree/schedule.ts';
import {
  createCashfreeWebhookSignature,
  getCashfreeWebhookEventKey,
  verifyCashfreeWebhookSignature,
} from '../lib/cashfree/security.ts';
import {
  decideVerifiedWebhookUpdate,
  getCashfreeAuthorizationAttemptStatus,
  isOlderCashfreeEvent,
  parseCashfreeWebhook,
} from '../lib/cashfree/webhook.ts';

const user = { id: 'advisor-a', email: 'advisor@example.test' };
const providerSubscription = {
  subscription_id: 'aw_test',
  subscription_status: 'ACTIVE',
  plan_details: {
    plan_id: 'aptiwise_monthly_49',
    plan_currency: 'INR',
    plan_recurring_amount: 49,
    plan_interval_type: 'MONTH',
    plan_intervals: 1,
  },
};
const attempt = {
  advisor_id: user.id,
  provider_plan_id: 'aptiwise_monthly_49',
  provider_subscription_id: 'aw_test',
  expected_amount: 49,
  currency: 'INR',
  interval_type: 'MONTH',
  intervals: 1,
  last_event_at: null,
};

class AtomicLeaseModel {
  status: 'PROCESSING' | 'PROCESSED' | 'FAILED' | 'REJECTED' | null = null;
  leaseExpiresAt = 0;
  token: string | null = null;
  attempts = 0;

  claim(now: number, token: string) {
    if (
      this.status === 'PROCESSED' ||
      this.status === 'REJECTED' ||
      (this.status !== null && this.leaseExpiresAt > now)
    ) {
      return false;
    }
    this.status = 'PROCESSING';
    this.leaseExpiresAt = now + 120_000;
    this.token = token;
    this.attempts += 1;
    return true;
  }

  complete(token: string) {
    if (this.status !== 'PROCESSING' || token !== this.token) return false;
    this.status = 'PROCESSED';
    this.token = null;
    return true;
  }

  fail(token: string, now: number) {
    if (this.status !== 'PROCESSING' || token !== this.token) return false;
    this.status = 'FAILED';
    this.leaseExpiresAt = now + 30_000;
    return true;
  }
}

test('only logical monthly and yearly selections are allowlisted', () => {
  assert.equal(getTrustedCashfreePlan('monthly')?.cashfreePlanId, 'aptiwise_monthly_49');
  assert.equal(getTrustedCashfreePlan('yearly')?.cashfreePlanId, 'aptiwise_yearly_499');
  assert.equal(getTrustedCashfreePlan('aptiwise_monthly_49'), null);
  assert.equal(getTrustedCashfreePlan({ plan: 'monthly', amount: 1 }), null);
});

test('first charge requests the next IST calendar day at midnight', () => {
  assert.equal(
    getEarliestCashfreeFirstChargeTime(new Date('2026-09-02T10:00:00.000Z')),
    '2026-09-02T18:30:00.000Z',
  );
  assert.equal(
    getEarliestCashfreeFirstChargeTime(new Date('2026-09-02T18:45:00.000Z')),
    '2026-09-03T18:30:00.000Z',
  );
});

test('first charge scheduling rejects an invalid creation time', () => {
  assert.throws(() => getEarliestCashfreeFirstChargeTime(new Date(Number.NaN)));
});

test('unauthenticated subscription creation is rejected', () => {
  assert.deepEqual(
    validateSubscriptionCheckoutRequest(null, { plan: 'monthly', phone: '9876543210' }),
    { ok: false, status: 401 },
  );
});

test('checkout ignores browser amounts and rejects arbitrary plans', () => {
  assert.equal(
    validateSubscriptionCheckoutRequest(user, {
      plan: 'cashfree-plan-from-browser',
      phone: '9876543210',
      amount: 1,
    }).status,
    400,
  );
});

test('webhook signature uses raw body and rejects invalid or stale signatures', async () => {
  const timestamp = String(Date.now());
  const rawBody = '{"payment_amount":49.00}';
  const secret = 'test-only-secret';
  const signature = await createCashfreeWebhookSignature(timestamp, rawBody, secret);
  assert.equal(
    await verifyCashfreeWebhookSignature({ timestamp, rawBody, signature, secret }),
    true,
  );
  assert.equal(
    await verifyCashfreeWebhookSignature({ timestamp, rawBody: '{}', signature, secret }),
    false,
  );
  assert.equal(
    await verifyCashfreeWebhookSignature({
      timestamp: String(Date.now() - 600_000),
      rawBody,
      signature,
      secret,
    }),
    false,
  );
});

test('idempotency key is stable', () => {
  assert.equal(getCashfreeWebhookEventKey('event-1', 'hash'), 'event-1');
  assert.equal(getCashfreeWebhookEventKey(null, 'hash'), 'hash');
});

test('first lease claim wins and a concurrent duplicate claim fails', async () => {
  const ledger = new AtomicLeaseModel();
  const results = await Promise.all([
    Promise.resolve().then(() => ledger.claim(1_000, 'worker-a')),
    Promise.resolve().then(() => ledger.claim(1_000, 'worker-b')),
  ]);
  assert.equal(results.filter(Boolean).length, 1);
  assert.equal(ledger.attempts, 1);
});

test('processed events cannot be reclaimed', () => {
  const ledger = new AtomicLeaseModel();
  assert.equal(ledger.claim(1_000, 'worker-a'), true);
  assert.equal(ledger.complete('worker-a'), true);
  assert.equal(ledger.claim(999_999, 'worker-b'), false);
});

test('a failed worker can be reclaimed after its retry lease', () => {
  const ledger = new AtomicLeaseModel();
  assert.equal(ledger.claim(1_000, 'worker-a'), true);
  assert.equal(ledger.fail('worker-a', 2_000), true);
  assert.equal(ledger.claim(31_999, 'worker-b'), false);
  assert.equal(ledger.claim(32_000, 'worker-b'), true);
  assert.equal(ledger.complete('worker-a'), false);
  assert.equal(ledger.complete('worker-b'), true);
});

test('two workers cannot both reclaim the same expired lease', async () => {
  const ledger = new AtomicLeaseModel();
  assert.equal(ledger.claim(1_000, 'crashed-worker'), true);
  const results = await Promise.all([
    Promise.resolve().then(() => ledger.claim(121_000, 'worker-b')),
    Promise.resolve().then(() => ledger.claim(121_000, 'worker-c')),
  ]);
  assert.equal(results.filter(Boolean).length, 1);
  assert.equal(ledger.attempts, 2);
});

test('AUTH success never activates entitlement', () => {
  const event = parseCashfreeWebhook({
    type: 'SUBSCRIPTION_PAYMENT_SUCCESS',
    event_time: '2026-09-02T00:00:00Z',
    data: {
      subscription_id: 'aw_test',
      payment_type: 'AUTH',
      payment_status: 'SUCCESS',
      payment_amount: 1,
      payment_currency: 'INR',
    },
  });
  assert.equal(
    decideVerifiedWebhookUpdate({ event, attempt, providerSubscription }).kind,
    'ignore',
  );
});

test('authorization states map pending, active, and definitive failure safely', () => {
  assert.equal(getCashfreeAuthorizationAttemptStatus('PENDING', 'INITIALIZED'), 'AUTH_PENDING');
  assert.equal(
    getCashfreeAuthorizationAttemptStatus('PENDING', 'BANK_APPROVAL_PENDING'),
    'AUTH_PENDING',
  );
  assert.equal(getCashfreeAuthorizationAttemptStatus('ACTIVE', 'ACTIVE'), 'AUTHORIZED');
  assert.equal(getCashfreeAuthorizationAttemptStatus('FAILED', 'INITIALIZED'), 'FAILED');
  assert.equal(getCashfreeAuthorizationAttemptStatus('REJECTED', 'INITIALIZED'), 'FAILED');
  assert.equal(getCashfreeAuthorizationAttemptStatus('CANCELLED', 'INITIALIZED'), 'FAILED');
});

test('pending authorization event remains non-entitling', () => {
  const event = parseCashfreeWebhook({
    type: 'SUBSCRIPTION_AUTH_STATUS',
    event_time: '2026-09-02T00:00:00Z',
    data: {
      subscription_id: 'aw_test',
      authorization_details: { authorization_status: 'PENDING' },
    },
  });
  const decision = decideVerifiedWebhookUpdate({
    event,
    attempt,
    providerSubscription: { ...providerSubscription, subscription_status: 'BANK_APPROVAL_PENDING' },
  });
  assert.deepEqual(decision, {
    kind: 'ignore',
    attemptStatus: 'AUTH_PENDING',
    providerStatus: 'BANK_APPROVAL_PENDING',
  });
});

test('same-timestamp auth and status events preserve authoritative provider state', () => {
  const timestamp = '2026-09-02T00:00:00Z';
  assert.equal(isOlderCashfreeEvent(timestamp, timestamp), false);
  assert.equal(isOlderCashfreeEvent('2026-09-01T23:59:59Z', timestamp), true);
  const authEvent = parseCashfreeWebhook({
    type: 'SUBSCRIPTION_AUTH_STATUS',
    event_time: timestamp,
    data: {
      subscription_id: 'aw_test',
      authorization_details: { authorization_status: 'PENDING' },
    },
  });
  const statusEvent = parseCashfreeWebhook({
    type: 'SUBSCRIPTION_STATUS_CHANGED',
    event_time: timestamp,
    data: { subscription_id: 'aw_test' },
  });
  const pendingProvider = {
    ...providerSubscription,
    subscription_status: 'BANK_APPROVAL_PENDING',
  };
  for (const event of [authEvent, statusEvent]) {
    assert.deepEqual(
      decideVerifiedWebhookUpdate({ event, attempt, providerSubscription: pendingProvider }),
      {
        kind: 'ignore',
        attemptStatus: 'AUTH_PENDING',
        providerStatus: 'BANK_APPROVAL_PENDING',
      },
    );
  }
});

test('same-timestamp active auth and status events cannot downgrade authorization', () => {
  const timestamp = '2026-09-02T00:00:00Z';
  const events = [
    parseCashfreeWebhook({
      type: 'SUBSCRIPTION_AUTH_STATUS',
      event_time: timestamp,
      data: {
        subscription_id: 'aw_test',
        authorization_details: { authorization_status: 'ACTIVE' },
      },
    }),
    parseCashfreeWebhook({
      type: 'SUBSCRIPTION_STATUS_CHANGED',
      event_time: timestamp,
      data: { subscription_id: 'aw_test' },
    }),
  ];
  for (const event of events) {
    const decision = decideVerifiedWebhookUpdate({ event, attempt, providerSubscription });
    assert.equal(decision.kind, 'ignore');
    assert.equal(decision.attemptStatus, 'AUTHORIZED');
    assert.equal(decision.providerStatus, 'ACTIVE');
  }
});

test('matching recurring success activates the trusted entitlement', () => {
  const event = parseCashfreeWebhook({
    type: 'SUBSCRIPTION_PAYMENT_SUCCESS',
    event_time: '2026-09-02T00:00:00Z',
    data: {
      subscription_id: 'aw_test',
      payment_type: 'CHARGE',
      payment_status: 'SUCCESS',
      payment_amount: 49,
      payment_currency: 'INR',
      payment_initiated_date: '2026-09-02T00:00:00Z',
    },
  });
  const decision = decideVerifiedWebhookUpdate({ event, attempt, providerSubscription });
  assert.deepEqual(decision, {
    kind: 'entitlement',
    attemptStatus: 'ACTIVE',
    plan: 'MONTHLY',
    status: 'ACTIVE',
    periodEnd: '2026-10-02T00:00:00.000Z',
    providerStatus: 'ACTIVE',
  });
  assert.deepEqual(
    decideVerifiedWebhookUpdate({ event, attempt, providerSubscription }),
    decision,
    'replaying the same payment computes the same period end rather than extending it again',
  );
});

test('amount and provider plan mismatches are rejected', () => {
  const event = parseCashfreeWebhook({
    type: 'SUBSCRIPTION_PAYMENT_SUCCESS',
    event_time: '2026-09-02T00:00:00Z',
    data: {
      subscription_id: 'aw_test',
      payment_type: 'CHARGE',
      payment_status: 'SUCCESS',
      payment_amount: 1,
      payment_currency: 'INR',
    },
  });
  assert.throws(() =>
    decideVerifiedWebhookUpdate({ event, attempt, providerSubscription }),
  );
  assert.throws(() =>
    decideVerifiedWebhookUpdate({
      event,
      attempt,
      providerSubscription: {
        ...providerSubscription,
        plan_details: { ...providerSubscription.plan_details, plan_id: 'wrong' },
      },
    }),
  );
});

test('malformed events cannot produce an entitlement decision', () => {
  assert.throws(() =>
    parseCashfreeWebhook({
      type: 'SUBSCRIPTION_PAYMENT_SUCCESS',
      data: { subscription_id: 'aw_test' },
    }),
  );
});
