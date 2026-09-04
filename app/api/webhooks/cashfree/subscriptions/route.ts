import { NextResponse } from 'next/server';
import { getCashfreeApplicationArgs } from '@/lib/cashfree/application';
import {
  getCashfreeSubscription,
  getCashfreeWebhookSigningSecret,
} from '@/lib/cashfree/server';
import {
  getCashfreeWebhookEventKey,
  namespaceCashfreeWebhookEventKey,
  sha256Hex,
  verifyCashfreeWebhookSignature,
} from '@/lib/cashfree/security';
import {
  decideVerifiedWebhookUpdate,
  getWebhookSubscriptionId,
  parseCashfreeWebhook,
  WebhookValidationError,
} from '@/lib/cashfree/webhook';
import { createAdminClient } from '@/lib/supabase/admin';
import { getCashfreeRuntimeConfig } from '@/lib/cashfree/config';

export const dynamic = 'force-dynamic';

export async function POST(request: Request) {
  const cashfree = getCashfreeRuntimeConfig();
  const rawBody = await request.text();
  const signature = request.headers.get('x-webhook-signature');
  const timestamp = request.headers.get('x-webhook-timestamp');
  const version = request.headers.get('x-webhook-version');
  if (!signature || !timestamp || version !== '2025-01-01') {
    return NextResponse.json({ error: 'Invalid webhook.' }, { status: 400 });
  }
  const valid = await verifyCashfreeWebhookSignature({
    timestamp,
    rawBody,
    signature,
    secret: getCashfreeWebhookSigningSecret(),
  });
  if (!valid)
    return NextResponse.json({ error: 'Invalid webhook.' }, { status: 400 });

  let event: ReturnType<typeof parseCashfreeWebhook>;
  try {
    event = parseCashfreeWebhook(JSON.parse(rawBody));
  } catch {
    return NextResponse.json({ error: 'Invalid webhook.' }, { status: 400 });
  }
  const subscriptionId = getWebhookSubscriptionId(event);
  if (!subscriptionId)
    return NextResponse.json({ error: 'Invalid webhook.' }, { status: 400 });

  const admin = createAdminClient();
  const payloadHash = await sha256Hex(rawBody);
  const providerEventKey = getCashfreeWebhookEventKey(
    request.headers.get('x-idempotency-key'),
    payloadHash,
  );
  // Preserve historical sandbox keys while namespacing Live deliveries.
  const eventKey = namespaceCashfreeWebhookEventKey(
    providerEventKey,
    cashfree.environment,
  );
  const { data: claimRows, error: claimError } = await admin.rpc(
    'claim_cashfree_webhook_event',
    {
      p_event_key: eventKey,
      p_event_type: event.type,
      p_provider_subscription_id: subscriptionId,
      p_payload_hash: payloadHash,
      p_provider_event_at: event.event_time,
      p_lease_seconds: 120,
    },
  );
  if (claimError) {
    return NextResponse.json(
      { error: 'Webhook unavailable.' },
      { status: 503 },
    );
  }
  const claim = Array.isArray(claimRows) ? claimRows[0] : claimRows;
  if (!claim || claim.payload_matches !== true) {
    return NextResponse.json(
      { error: 'Invalid webhook identity.' },
      { status: 400 },
    );
  }
  if (!claim.claimed) {
    if (
      claim.current_status === 'PROCESSED' ||
      claim.current_status === 'REJECTED'
    ) {
      return NextResponse.json({ received: true });
    }
    return NextResponse.json(
      { error: 'Webhook processing is already in progress.' },
      { status: 409 },
    );
  }
  const claimToken = claim.current_claim_token as string;

  try {
    const { data: attempt, error: attemptError } = await admin
      .from('payment_subscription_attempts')
      .select('*')
      .eq('provider', 'CASHFREE')
      .eq('environment', cashfree.databaseEnvironment)
      .eq('provider_subscription_id', subscriptionId)
      .maybeSingle();
    if (attemptError)
      throw new Error('Unable to load provider subscription binding.');
    if (!attempt)
      throw new WebhookValidationError('Unknown provider subscription.');

    const providerSubscription = await getCashfreeSubscription(subscriptionId);
    const decision = decideVerifiedWebhookUpdate({
      event,
      attempt,
      providerSubscription,
      config: cashfree,
    });
    const { data: appliedRows, error: applyError } = await admin.rpc(
      'apply_cashfree_webhook_event',
      getCashfreeApplicationArgs(
        event,
        decision,
        attempt.id,
        eventKey,
        claimToken,
      ),
    );
    if (applyError) throw new Error('Atomic webhook application failed.');
    const applied = Array.isArray(appliedRows) ? appliedRows[0] : appliedRows;
    if (
      !applied ||
      !['APPLIED', 'DUPLICATE_PAYMENT'].includes(applied.outcome)
    ) {
      throw new Error('Webhook lease was lost.');
    }
    return NextResponse.json({ received: true });
  } catch (error) {
    if (error instanceof WebhookValidationError) {
      await admin.rpc('reject_cashfree_webhook_event', {
        p_event_key: eventKey,
        p_claim_token: claimToken,
        p_error_code: 'INVALID_PROVIDER_EVENT',
      });
      return NextResponse.json(
        { error: 'Invalid webhook event.' },
        { status: 400 },
      );
    }
    await admin.rpc('fail_cashfree_webhook_event', {
      p_event_key: eventKey,
      p_claim_token: claimToken,
      p_error_code: 'RETRYABLE_PROCESSING_FAILURE',
      p_retry_after_seconds: 30,
    });
    return NextResponse.json(
      { error: 'Webhook processing failed.' },
      { status: 500 },
    );
  }
}
