/* oxlint-disable typescript/no-floating-promises -- node:test registers promise-returning callbacks at module scope. */
import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
import { getCashfreeApplicationArgs } from '../lib/cashfree/application.ts';
import {
  getCashfreePlanConfiguration,
  getCashfreeRuntimeConfig,
} from '../lib/cashfree/config.ts';
import { validateSubscriptionCheckoutRequest } from '../lib/cashfree/checkout.ts';
import {
  addPlanPeriod,
  getTrustedCashfreePlan,
} from '../lib/cashfree/plans.ts';
import { getPaymentStatusMessage } from '../lib/cashfree/payment-status.ts';
import { getEarliestCashfreeFirstChargeTime } from '../lib/cashfree/schedule.ts';
import {
  createCashfreeWebhookSignature,
  getCashfreeWebhookEventKey,
  namespaceCashfreeWebhookEventKey,
  verifyCashfreeWebhookSignature,
} from '../lib/cashfree/security.ts';
import {
  decideVerifiedWebhookUpdate,
  getCashfreeAuthorizationAttemptStatus,
  isOlderCashfreeEvent,
  parseCashfreeWebhook,
} from '../lib/cashfree/webhook.ts';

process.env.CASHFREE_ENV = 'sandbox';
process.env.CASHFREE_API_VERSION = '2025-01-01';
process.env.CASHFREE_CLIENT_ID = 'test-only-client-id';
process.env.CASHFREE_CLIENT_SECRET = 'test-only-client-secret';
process.env.CASHFREE_MONTHLY_PLAN_ID = 'aptiwise_monthly_49';
process.env.CASHFREE_YEARLY_PLAN_ID = 'aptiwise_yearly_499';

const configuration = (environment: 'sandbox' | 'production') => ({
  CASHFREE_ENV: environment,
  CASHFREE_API_VERSION: '2025-01-01',
  CASHFREE_CLIENT_ID: 'test-only-client-id',
  CASHFREE_CLIENT_SECRET: 'test-only-client-secret',
  CASHFREE_MONTHLY_PLAN_ID: 'aptiwise_monthly_49',
  CASHFREE_YEARLY_PLAN_ID: 'aptiwise_yearly_499',
});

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
  assert.equal(
    getTrustedCashfreePlan('monthly')?.cashfreePlanId,
    'aptiwise_monthly_49',
  );
  assert.equal(
    getTrustedCashfreePlan('yearly')?.cashfreePlanId,
    'aptiwise_yearly_499',
  );
  assert.equal(getTrustedCashfreePlan('aptiwise_monthly_49'), null);
  assert.equal(getTrustedCashfreePlan({ plan: 'monthly', amount: 1 }), null);
});

test('Cashfree environment selects only the matching fixed API host', () => {
  const sandbox = getCashfreeRuntimeConfig(configuration('sandbox'));
  const production = getCashfreeRuntimeConfig(configuration('production'));
  assert.equal(sandbox.baseUrl, 'https://sandbox.cashfree.com/pg');
  assert.equal(sandbox.databaseEnvironment, 'SANDBOX');
  assert.equal(production.baseUrl, 'https://api.cashfree.com/pg');
  assert.equal(production.databaseEnvironment, 'PRODUCTION');
  assert.equal(sandbox.apiVersion, '2025-01-01');
  assert.equal(production.apiVersion, '2025-01-01');
});

test('Cashfree configuration rejects invalid environments and crossed plan markers', () => {
  assert.throws(() =>
    getCashfreeRuntimeConfig({
      ...configuration('sandbox'),
      CASHFREE_ENV: 'staging',
    }),
  );
  assert.throws(() =>
    getCashfreePlanConfiguration({
      ...configuration('production'),
      CASHFREE_MONTHLY_PLAN_ID: 'aptiwise_test_monthly',
    }),
  );
  assert.throws(() =>
    getCashfreePlanConfiguration({
      ...configuration('sandbox'),
      CASHFREE_YEARLY_PLAN_ID: 'aptiwise_live_yearly',
    }),
  );
});

test('sandbox and production webhook identities cannot cross-match', () => {
  const providerKey = 'provider-event-key';
  assert.equal(
    namespaceCashfreeWebhookEventKey(providerKey, 'sandbox'),
    providerKey,
  );
  assert.equal(
    namespaceCashfreeWebhookEventKey(providerKey, 'production'),
    `PRODUCTION:${providerKey}`,
  );
  assert.notEqual(
    namespaceCashfreeWebhookEventKey(providerKey, 'sandbox'),
    namespaceCashfreeWebhookEventKey(providerKey, 'production'),
  );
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
    validateSubscriptionCheckoutRequest(null, {
      plan: 'monthly',
      phone: '9876543210',
    }),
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
  const signature = await createCashfreeWebhookSignature(
    timestamp,
    rawBody,
    secret,
  );
  assert.equal(
    await verifyCashfreeWebhookSignature({
      timestamp,
      rawBody,
      signature,
      secret,
    }),
    true,
  );
  assert.equal(
    await verifyCashfreeWebhookSignature({
      timestamp,
      rawBody: '{}',
      signature,
      secret,
    }),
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
  assert.equal(
    getCashfreeAuthorizationAttemptStatus('PENDING', 'INITIALIZED'),
    'AUTH_PENDING',
  );
  assert.equal(
    getCashfreeAuthorizationAttemptStatus('PENDING', 'BANK_APPROVAL_PENDING'),
    'AUTH_PENDING',
  );
  assert.equal(
    getCashfreeAuthorizationAttemptStatus('ACTIVE', 'ACTIVE'),
    'AUTHORIZED',
  );
  assert.equal(
    getCashfreeAuthorizationAttemptStatus('FAILED', 'INITIALIZED'),
    'FAILED',
  );
  assert.equal(
    getCashfreeAuthorizationAttemptStatus('REJECTED', 'INITIALIZED'),
    'FAILED',
  );
  assert.equal(
    getCashfreeAuthorizationAttemptStatus('CANCELLED', 'INITIALIZED'),
    'FAILED',
  );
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
    providerSubscription: {
      ...providerSubscription,
      subscription_status: 'BANK_APPROVAL_PENDING',
    },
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
      decideVerifiedWebhookUpdate({
        event,
        attempt,
        providerSubscription: pendingProvider,
      }),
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
    const decision = decideVerifiedWebhookUpdate({
      event,
      attempt,
      providerSubscription,
    });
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
      payment_schedule_date: '2026-09-02T00:00:00Z',
    },
  });
  const decision = decideVerifiedWebhookUpdate({
    event,
    attempt,
    providerSubscription,
  });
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
        plan_details: {
          ...providerSubscription.plan_details,
          plan_id: 'wrong',
        },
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

test('missing or unknown payment type cannot grant paid access', () => {
  for (const paymentType of [undefined, 'UNKNOWN', 'auth']) {
    const event = parseCashfreeWebhook({
      type: 'SUBSCRIPTION_PAYMENT_SUCCESS',
      event_time: '2026-09-04T00:00:00Z',
      data: {
        subscription_id: 'aw_test',
        payment_type: paymentType,
        payment_status: 'SUCCESS',
        payment_amount: 49,
        payment_currency: 'INR',
      },
    });
    assert.throws(() =>
      decideVerifiedWebhookUpdate({ event, attempt, providerSubscription }),
    );
  }
});

test('failed or cancelled AUTH never changes paid entitlement', () => {
  for (const type of [
    'SUBSCRIPTION_PAYMENT_FAILED',
    'SUBSCRIPTION_PAYMENT_CANCELLED',
  ]) {
    const event = parseCashfreeWebhook({
      type,
      event_time: '2026-09-04T00:00:00Z',
      data: {
        subscription_id: 'aw_test',
        payment_type: 'AUTH',
        payment_amount: 1,
      },
    });
    assert.equal(
      decideVerifiedWebhookUpdate({ event, attempt, providerSubscription })
        .kind,
      'ignore',
    );
  }
});

test('AUTH success does not claim authorization while bank approval is pending', () => {
  const event = parseCashfreeWebhook({
    type: 'SUBSCRIPTION_PAYMENT_SUCCESS',
    event_time: '2026-09-04T00:00:00Z',
    data: {
      subscription_id: 'aw_test',
      payment_type: 'AUTH',
      payment_status: 'SUCCESS',
      payment_amount: 1,
    },
  });
  const decision = decideVerifiedWebhookUpdate({
    event,
    attempt,
    providerSubscription: {
      ...providerSubscription,
      subscription_status: 'BANK_APPROVAL_PENDING',
    },
  });
  assert.equal(decision.kind, 'ignore');
  assert.equal(decision.attemptStatus, 'AUTH_PENDING');
});

function chargeEvent(
  data: Record<string, unknown> = {},
  type = 'SUBSCRIPTION_PAYMENT_SUCCESS',
) {
  return parseCashfreeWebhook({
    type,
    event_time: '2026-09-04T00:00:00Z',
    data: {
      subscription_id: 'aw_test',
      payment_type: 'CHARGE',
      payment_status: 'SUCCESS',
      payment_amount: 49,
      payment_currency: 'INR',
      payment_initiated_date: '2026-09-02T12:00:00+05:30',
      payment_schedule_date: '2026-09-04T00:10:00+05:30',
      ...data,
    },
  });
}

test('CHARGE activation rejects each untrusted billing or binding field', () => {
  for (const data of [
    { payment_amount: 1 },
    { payment_currency: 'USD' },
    { payment_status: 'PENDING' },
    { payment_status: 'FAILED' },
    { subscription_id: 'other-advisor-subscription' },
  ]) {
    assert.throws(() =>
      decideVerifiedWebhookUpdate({
        event: chargeEvent(data),
        attempt,
        providerSubscription,
      }),
    );
  }
  for (const provider of [
    { ...providerSubscription, subscription_id: 'another-subscription' },
    {
      ...providerSubscription,
      plan_details: {
        ...providerSubscription.plan_details,
        plan_id: 'not-allowlisted',
      },
    },
  ])
    assert.throws(() =>
      decideVerifiedWebhookUpdate({
        event: chargeEvent(),
        attempt,
        providerSubscription: provider,
      }),
    );
});

test('monthly period uses signed billing date, not initialization or delivery', () => {
  const decision = decideVerifiedWebhookUpdate({
    event: chargeEvent(),
    attempt,
    providerSubscription,
  });
  assert.equal(
    decision.kind === 'entitlement' && decision.periodEnd,
    '2026-10-03T18:40:00.000Z',
  );
  const replay = chargeEvent();
  replay.event_time = '2026-09-06T00:00:00Z';
  assert.deepEqual(
    decideVerifiedWebhookUpdate({
      event: replay,
      attempt,
      providerSubscription,
    }),
    decision,
  );
});

test('yearly period uses signed billing date and INR499 allowlist', () => {
  const yearlyAttempt = {
    ...attempt,
    provider_plan_id: 'aptiwise_yearly_499',
    expected_amount: 499,
    interval_type: 'YEAR',
  };
  const yearlyProvider = {
    ...providerSubscription,
    plan_details: {
      ...providerSubscription.plan_details,
      plan_id: 'aptiwise_yearly_499',
      plan_recurring_amount: 499,
      plan_interval_type: 'YEAR',
    },
  };
  const decision = decideVerifiedWebhookUpdate({
    event: chargeEvent({ payment_amount: 499 }),
    attempt: yearlyAttempt,
    providerSubscription: yearlyProvider,
  });
  assert.equal(
    decision.kind === 'entitlement' && decision.periodEnd,
    '2027-09-03T18:40:00.000Z',
  );
  assert.throws(() =>
    decideVerifiedWebhookUpdate({
      event: chargeEvent(),
      attempt: yearlyAttempt,
      providerSubscription: yearlyProvider,
    }),
  );
});

test('missing, invalid, or timezone-ambiguous billing date fails closed', () => {
  for (const value of [
    undefined,
    '',
    'not-a-date',
    '2026-09-04T00:10:00',
    '2026-02-30T00:00:00Z',
  ]) {
    assert.throws(() =>
      decideVerifiedWebhookUpdate({
        event: chargeEvent({ payment_schedule_date: value }),
        attempt,
        providerSubscription,
      }),
    );
  }
});

test('monthly and yearly calendar ends clamp in IST, including leap years', () => {
  assert.equal(
    addPlanPeriod(
      new Date('2026-01-31T00:10:00+05:30'),
      getTrustedCashfreePlan('monthly')!,
    ).toISOString(),
    '2026-02-27T18:40:00.000Z',
  );
  assert.equal(
    addPlanPeriod(
      new Date('2024-02-29T00:10:00+05:30'),
      getTrustedCashfreePlan('yearly')!,
    ).toISOString(),
    '2025-02-27T18:40:00.000Z',
  );
  assert.equal(
    addPlanPeriod(
      new Date('2024-01-31T12:00:00+05:30'),
      getTrustedCashfreePlan('monthly')!,
    ).toISOString(),
    '2024-02-29T06:30:00.000Z',
  );
});

test('CHARGE failure and cancellation never activate entitlement', () => {
  for (const [type, status] of [
    ['SUBSCRIPTION_PAYMENT_FAILED', 'PAST_DUE'],
    ['SUBSCRIPTION_PAYMENT_CANCELLED', 'CANCELLED'],
  ]) {
    const decision = decideVerifiedWebhookUpdate({
      event: chargeEvent({}, type),
      attempt,
      providerSubscription,
    });
    assert.equal(decision.kind === 'entitlement' && decision.status, status);
  }
});

test('AUTH pending, rejected and failed leave an existing paid entitlement unchanged', () => {
  for (const authorization_status of [
    'PENDING',
    'REJECTED',
    'FAILED',
    'CANCELLED',
  ]) {
    const existing = {
      status: 'ACTIVE',
      current_period_end: '2026-10-04T00:00:00Z',
    };
    const event = chargeEvent(
      { payment_type: 'AUTH', authorization_details: { authorization_status } },
      'SUBSCRIPTION_AUTH_STATUS',
    );
    const decision = decideVerifiedWebhookUpdate({
      event,
      attempt,
      providerSubscription,
    });
    const after =
      decision.kind === 'entitlement'
        ? { ...existing, status: decision.status }
        : existing;
    assert.equal(decision.kind, 'ignore');
    assert.deepEqual(after, existing);
  }
});

test('return-page copy distinguishes pending, authorization, active, failure and expiry', () => {
  for (const [state, title] of [
    ['AUTH_PENDING', 'Awaiting Cashfree confirmation'],
    ['AUTHORIZED', 'Mandate authorized — payment pending'],
    ['FAILED', 'Authorization or payment failed'],
    ['PAST_DUE', 'Subscription payment failed'],
    ['CANCELLED', 'Subscription checkout cancelled'],
    ['EXPIRED', 'Subscription expired'],
  ]) {
    const message = getPaymentStatusMessage(
      {
        subscription: null,
        attempt: {
          status: state,
          logical_plan: 'monthly',
          provider_status: null,
        },
      },
      false,
    );
    assert.equal(message.title, title);
    if (state === 'AUTHORIZED')
      assert.match(
        message.description,
        /₹1 authorization is not your ₹49 monthly or ₹499 yearly plan payment/,
      );
  }
  assert.equal(
    getPaymentStatusMessage(
      {
        subscription: {
          status: 'ACTIVE',
          plan: 'MONTHLY',
          current_period_end: null,
        },
        attempt: null,
      },
      false,
    ).title,
    'Your AptiWise plan is active',
  );
  assert.equal(
    getPaymentStatusMessage(null, true).title,
    'Payment status unavailable',
  );
});

test('transaction payload includes charge identity, fence, and immutable billing fields', () => {
  const event = chargeEvent({ cf_payment_id: 'fixture-charge-1' });
  const decision = decideVerifiedWebhookUpdate({
    event,
    attempt,
    providerSubscription,
  });
  const args = getCashfreeApplicationArgs(
    event,
    decision,
    'fixture-attempt',
    'event-1',
    'fixture-fence',
  );
  assert.equal(args.p_provider_payment_id, 'fixture-charge-1');
  assert.equal(args.p_claim_token, 'fixture-fence');
  assert.equal(args.p_event_rank, 40);
  assert.equal(args.p_payment_type, 'CHARGE');
  assert.equal(args.p_payment_status, 'SUCCESS');
  assert.equal(args.p_payment_amount, 49);
  assert.equal(args.p_period_start, '2026-09-04T00:10:00+05:30');
  assert.equal(args.p_period_end, '2026-10-03T18:40:00.000Z');
  assert.equal(
    'advisor_id' in args,
    false,
    'RPC resolves advisor from its locked binding',
  );
  assert.throws(() =>
    getCashfreeApplicationArgs(chargeEvent(), decision, 'a', 'e', 'f'),
  );
});

test('AUTH application has no entitlement or successful-payment receipt', () => {
  const event = chargeEvent(
    {
      payment_type: 'AUTH',
      payment_status: 'FAILED',
      cf_payment_id: 'auth-payment',
    },
    'SUBSCRIPTION_PAYMENT_FAILED',
  );
  const decision = decideVerifiedWebhookUpdate({
    event,
    attempt,
    providerSubscription,
  });
  const args = getCashfreeApplicationArgs(event, decision, 'a', 'e', 'f');
  assert.equal(args.p_decision_kind, 'IGNORE');
  assert.equal(args.p_entitlement_status, null);
  assert.equal(args.p_provider_payment_id, null);
  assert.equal(args.p_period_start, null);
  assert.equal(args.p_period_end, null);
});

test('equal-time ordering ranks lifecycle terminal over charge success over failure over AUTH', () => {
  const events = [
    chargeEvent({ cf_payment_id: 'charge' }),
    chargeEvent(
      { payment_status: 'FAILED', cf_payment_id: 'charge' },
      'SUBSCRIPTION_PAYMENT_FAILED',
    ),
    chargeEvent({ payment_type: 'AUTH' }),
    chargeEvent({}, 'SUBSCRIPTION_STATUS_CHANGED'),
  ];
  const ranks = events.map((event, index) => {
    const provider =
      index === 3
        ? { ...providerSubscription, subscription_status: 'CANCELLED' }
        : providerSubscription;
    return getCashfreeApplicationArgs(
      event,
      decideVerifiedWebhookUpdate({
        event,
        attempt,
        providerSubscription: provider,
      }),
      'a',
      'e',
      'f',
    ).p_event_rank;
  });
  assert.deepEqual(ranks, [40, 30, 20, 50]);
});

test('HTTP handler has no entitlement/checkout writes outside the atomic RPC', () => {
  const source = readFileSync(
    new URL(
      '../app/api/webhooks/cashfree/subscriptions/route.ts',
      import.meta.url,
    ),
    'utf8',
  );
  assert.match(source, /apply_cashfree_webhook_event/);
  assert.doesNotMatch(
    source,
    /\.upsert\(|\.update\(|complete_cashfree_webhook_event/,
  );
  assert.ok(
    source.indexOf('verifyCashfreeWebhookSignature({') <
      source.indexOf("'claim_cashfree_webhook_event'"),
  );
});

test('environment-aware atomic migration scopes trusted processing and preserves grants', () => {
  const source = readFileSync(
    new URL(
      '../supabase/migrations/202609040001_cashfree_environment_support.sql',
      import.meta.url,
    ),
    'utf8',
  );
  assert.match(source, /v_attempt\.environment/);
  assert.match(source, /environment = v_attempt\.environment/);
  assert.match(source, /'CASHFREE:' \|\| v_attempt\.environment/);
  assert.match(source, /values \('CASHFREE',v_attempt\.environment/);
  assert.doesNotMatch(source, /environment = 'SANDBOX'/);
  assert.doesNotMatch(source, /environment = 'PRODUCTION'/);
  assert.match(source, /revoke all on function[\s\S]*from public, anon, authenticated/);
  assert.match(source, /grant execute on function[\s\S]*to service_role/);
});
