import { getWebhookSubscriptionId, WebhookValidationError } from './webhook.ts';
import type {
  parseCashfreeWebhook,
  VerifiedWebhookDecision,
} from './webhook.ts';

// Only server code sends this payload, after signature/provider validation.
// Kept pure so RPC argument validation can be tested without real webhooks.
export function getCashfreeApplicationArgs(
  event: ReturnType<typeof parseCashfreeWebhook>,
  decision: VerifiedWebhookDecision,
  attemptId: string,
  eventKey: string,
  claimToken: string,
) {
  const active =
    decision.kind === 'entitlement' && decision.status === 'ACTIVE';
  const paymentEvent = [
    'SUBSCRIPTION_PAYMENT_SUCCESS',
    'SUBSCRIPTION_PAYMENT_FAILED',
    'SUBSCRIPTION_PAYMENT_CANCELLED',
  ].includes(event.type);
  const charge =
    paymentEvent &&
    decision.kind === 'entitlement' &&
    event.data.payment_type === 'CHARGE';
  const paymentId = event.data.cf_payment_id;
  if (
    charge &&
    (typeof paymentId !== 'string' ||
      !paymentId.trim() ||
      paymentId.length > 200)
  ) {
    throw new WebhookValidationError('Charge requires a provider payment ID.');
  }
  const entitlement = decision.kind === 'entitlement' ? decision : null;
  const rank =
    event.type === 'SUBSCRIPTION_STATUS_CHANGED' && entitlement
      ? 50
      : active
        ? 40
        : entitlement
          ? 30
          : decision.attemptStatus === 'AUTHORIZED'
            ? 20
            : decision.attemptStatus === 'FAILED'
              ? 15
              : 10;
  const stringValue = (key: string) =>
    typeof event.data[key] === 'string' ? event.data[key] : null;
  return {
    p_event_key: eventKey,
    p_claim_token: claimToken,
    p_attempt_id: attemptId,
    p_provider_subscription_id: getWebhookSubscriptionId(event),
    p_provider_payment_id: charge ? (paymentId as string) : null,
    p_provider_event_at: event.event_time,
    p_event_rank: rank,
    p_decision_kind: entitlement ? 'ENTITLEMENT' : 'IGNORE',
    p_attempt_status: decision.attemptStatus ?? 'AUTH_PENDING',
    p_provider_status: decision.providerStatus ?? null,
    p_entitlement_plan: entitlement?.plan ?? null,
    p_entitlement_status: entitlement?.status ?? null,
    p_period_end: entitlement?.periodEnd ?? null,
    p_payment_type: paymentEvent ? stringValue('payment_type') : null,
    p_payment_status: paymentEvent ? stringValue('payment_status') : null,
    p_payment_amount:
      typeof event.data.payment_amount === 'number'
        ? event.data.payment_amount
        : null,
    p_payment_currency: stringValue('payment_currency'),
    p_period_start: active ? stringValue('payment_schedule_date') : null,
  };
}
