import { z } from 'zod';
import { addPlanPeriod, getTrustedCashfreePlanById } from './plans.ts';
import type { CashfreeRuntimeConfig } from './config.ts';

const webhookSchema = z.object({
  type: z.string().min(1),
  event_time: z.iso.datetime({ offset: true }),
  data: z.record(z.string(), z.unknown()),
});

type Attempt = {
  advisor_id: string;
  provider_plan_id: string;
  provider_subscription_id: string;
  expected_amount: number;
  currency: string;
  interval_type: string;
  intervals: number;
  last_event_at: string | null;
};

export function getCashfreeAuthorizationAttemptStatus(
  authorizationStatus: string | null,
  providerStatus?: string,
) {
  if (providerStatus === 'ACTIVE' || authorizationStatus === 'ACTIVE') {
    return 'AUTHORIZED';
  }
  if (
    authorizationStatus === 'FAILED' ||
    authorizationStatus === 'REJECTED' ||
    authorizationStatus === 'CANCELLED'
  ) {
    return 'FAILED';
  }
  return 'AUTH_PENDING';
}

export function isOlderCashfreeEvent(
  eventTime: string,
  lastEventAt: string | null,
) {
  return Boolean(lastEventAt && new Date(eventTime) < new Date(lastEventAt));
}

export type VerifiedWebhookDecision =
  | { kind: 'ignore'; attemptStatus?: string; providerStatus?: string }
  | {
      kind: 'entitlement';
      attemptStatus: string;
      plan: 'MONTHLY' | 'YEARLY';
      status: 'ACTIVE' | 'PAST_DUE' | 'CANCELLED' | 'EXPIRED';
      periodEnd?: string;
      providerStatus?: string;
    };

export class WebhookValidationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'WebhookValidationError';
  }
}

function text(record: Record<string, unknown>, key: string) {
  return typeof record[key] === 'string' ? record[key] : null;
}

function number(record: Record<string, unknown>, key: string) {
  return typeof record[key] === 'number' ? record[key] : null;
}

function nestedRecord(record: Record<string, unknown>, key: string) {
  const value = record[key];
  return value && typeof value === 'object' && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null;
}

export function parseCashfreeWebhook(raw: unknown) {
  return webhookSchema.parse(raw);
}

export function getWebhookSubscriptionId(
  event: ReturnType<typeof parseCashfreeWebhook>,
) {
  return (
    text(event.data, 'subscription_id') ??
    (nestedRecord(event.data, 'subscription_details')
      ? text(
          nestedRecord(event.data, 'subscription_details')!,
          'subscription_id',
        )
      : null)
  );
}

export function decideVerifiedWebhookUpdate({
  event,
  attempt,
  providerSubscription,
  config,
}: {
  event: ReturnType<typeof parseCashfreeWebhook>;
  attempt: Attempt;
  providerSubscription: {
    subscription_id: string;
    subscription_status?: string;
    plan_details: {
      plan_id: string;
      plan_currency?: string;
      plan_recurring_amount?: number;
      plan_interval_type?: string | null;
      plan_intervals?: number | null;
    };
  };
  config?: Pick<CashfreeRuntimeConfig, 'monthlyPlanId' | 'yearlyPlanId'>;
}): VerifiedWebhookDecision {
  const plan = getTrustedCashfreePlanById(attempt.provider_plan_id, config);
  if (
    !plan ||
    providerSubscription.subscription_id !== attempt.provider_subscription_id ||
    getWebhookSubscriptionId(event) !== attempt.provider_subscription_id
  ) {
    throw new WebhookValidationError('Provider subscription binding mismatch.');
  }
  const providerPlan = providerSubscription.plan_details;
  if (
    providerPlan.plan_id !== plan.cashfreePlanId ||
    providerPlan.plan_currency !== plan.currency ||
    providerPlan.plan_recurring_amount !== plan.amount ||
    providerPlan.plan_interval_type !== plan.intervalType ||
    providerPlan.plan_intervals !== plan.intervals ||
    Number(attempt.expected_amount) !== plan.amount ||
    attempt.currency !== plan.currency ||
    attempt.interval_type !== plan.intervalType ||
    attempt.intervals !== plan.intervals
  ) {
    throw new WebhookValidationError(
      'Provider plan or billing configuration mismatch.',
    );
  }

  const providerStatus = providerSubscription.subscription_status;
  if (event.type === 'SUBSCRIPTION_AUTH_STATUS') {
    const authorization = nestedRecord(event.data, 'authorization_details');
    return {
      kind: 'ignore',
      attemptStatus: getCashfreeAuthorizationAttemptStatus(
        authorization ? text(authorization, 'authorization_status') : null,
        providerStatus,
      ),
      providerStatus,
    };
  }

  if (event.type === 'SUBSCRIPTION_STATUS_CHANGED') {
    if (providerStatus === 'EXPIRED' || providerStatus === 'COMPLETED') {
      return {
        kind: 'entitlement',
        attemptStatus: 'EXPIRED',
        plan: plan.entitlementPlan,
        status: 'EXPIRED',
        providerStatus,
      };
    }
    if (
      providerStatus === 'CANCELLED' ||
      providerStatus === 'CUSTOMER_CANCELLED'
    ) {
      return {
        kind: 'entitlement',
        attemptStatus: 'CANCELLED',
        plan: plan.entitlementPlan,
        status: 'CANCELLED',
        providerStatus,
      };
    }
    return {
      kind: 'ignore',
      attemptStatus: getCashfreeAuthorizationAttemptStatus(
        null,
        providerStatus,
      ),
      providerStatus,
    };
  }

  if (event.type === 'SUBSCRIPTION_PAYMENT_SUCCESS') {
    const paymentType = text(event.data, 'payment_type');
    const amount = number(event.data, 'payment_amount');
    const currency = text(event.data, 'payment_currency');
    const paymentStatus = text(event.data, 'payment_status');
    if (paymentType === 'AUTH') {
      return {
        kind: 'ignore',
        attemptStatus: getCashfreeAuthorizationAttemptStatus(
          null,
          providerStatus,
        ),
        providerStatus,
      };
    }
    if (
      paymentType !== 'CHARGE' ||
      amount !== plan.amount ||
      currency !== plan.currency ||
      paymentStatus !== 'SUCCESS'
    ) {
      throw new WebhookValidationError(
        'Successful payment details do not match the trusted plan.',
      );
    }
    // Periodic billing is anchored to the signed charge schedule, not mandate
    // creation, notification/initiation time, webhook arrival, or the current clock.
    const scheduledDate = z.iso
      .datetime({ offset: true })
      .safeParse(text(event.data, 'payment_schedule_date'));
    if (!scheduledDate.success) {
      throw new WebhookValidationError('Payment period is invalid.');
    }
    const periodStart = new Date(scheduledDate.data);
    return {
      kind: 'entitlement',
      attemptStatus: 'ACTIVE',
      plan: plan.entitlementPlan,
      status: 'ACTIVE',
      periodEnd: addPlanPeriod(periodStart, plan).toISOString(),
      providerStatus,
    };
  }

  if (event.type === 'SUBSCRIPTION_PAYMENT_FAILED') {
    if (text(event.data, 'payment_type') === 'AUTH') {
      return {
        kind: 'ignore',
        attemptStatus: getCashfreeAuthorizationAttemptStatus(
          'FAILED',
          providerStatus,
        ),
        providerStatus,
      };
    }
    if (text(event.data, 'payment_type') !== 'CHARGE') {
      throw new WebhookValidationError('Unknown payment type.');
    }
    return {
      kind: 'entitlement',
      attemptStatus: 'PAST_DUE',
      plan: plan.entitlementPlan,
      status: 'PAST_DUE',
      providerStatus,
    };
  }

  if (event.type === 'SUBSCRIPTION_PAYMENT_CANCELLED') {
    if (text(event.data, 'payment_type') === 'AUTH') {
      return {
        kind: 'ignore',
        attemptStatus: getCashfreeAuthorizationAttemptStatus(
          'CANCELLED',
          providerStatus,
        ),
        providerStatus,
      };
    }
    if (text(event.data, 'payment_type') !== 'CHARGE') {
      throw new WebhookValidationError('Unknown payment type.');
    }
    return {
      kind: 'entitlement',
      attemptStatus: 'CANCELLED',
      plan: plan.entitlementPlan,
      status: 'CANCELLED',
      providerStatus,
    };
  }
  return { kind: 'ignore', providerStatus };
}
