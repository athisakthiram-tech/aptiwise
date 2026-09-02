import { NextResponse } from 'next/server';
import { getCashfreeSubscription, getCashfreeWebhookSigningSecret } from '@/lib/cashfree/server';
import {
  getCashfreeWebhookEventKey,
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

export const dynamic = 'force-dynamic';

export async function POST(request: Request) {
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
  if (!valid) return NextResponse.json({ error: 'Invalid webhook.' }, { status: 400 });

  let event: ReturnType<typeof parseCashfreeWebhook>;
  try {
    event = parseCashfreeWebhook(JSON.parse(rawBody));
  } catch {
    return NextResponse.json({ error: 'Invalid webhook.' }, { status: 400 });
  }
  const subscriptionId = getWebhookSubscriptionId(event);
  if (!subscriptionId) return NextResponse.json({ error: 'Invalid webhook.' }, { status: 400 });

  const admin = createAdminClient();
  const payloadHash = await sha256Hex(rawBody);
  const eventKey = getCashfreeWebhookEventKey(
    request.headers.get('x-idempotency-key'),
    payloadHash,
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
    return NextResponse.json({ error: 'Webhook unavailable.' }, { status: 503 });
  }
  const claim = Array.isArray(claimRows) ? claimRows[0] : claimRows;
  if (!claim || claim.payload_matches !== true) {
    return NextResponse.json({ error: 'Invalid webhook identity.' }, { status: 400 });
  }
  if (!claim.claimed) {
    if (claim.current_status === 'PROCESSED' || claim.current_status === 'REJECTED') {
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
      .eq('environment', 'SANDBOX')
      .eq('provider_subscription_id', subscriptionId)
      .maybeSingle();
    if (attemptError) throw new Error('Unable to load provider subscription binding.');
    if (!attempt) throw new WebhookValidationError('Unknown provider subscription.');

    const { data: latestAttempt, error: latestAttemptError } = await admin
      .from('payment_subscription_attempts')
      .select('id')
      .eq('advisor_id', attempt.advisor_id)
      .eq('provider', 'CASHFREE')
      .order('created_at', { ascending: false })
      .limit(1)
      .single();
    if (latestAttemptError || !latestAttempt) {
      throw new Error('Unable to validate the current provider binding.');
    }

    const eventTime = new Date(event.event_time);
    if (attempt.last_event_at && eventTime <= new Date(attempt.last_event_at)) {
      const { data: completed, error: completeError } = await admin.rpc(
        'complete_cashfree_webhook_event',
        { p_event_key: eventKey, p_claim_token: claimToken },
      );
      if (completeError || completed !== true) throw new Error('Webhook lease was lost.');
      return NextResponse.json({ received: true });
    }

    const providerSubscription = await getCashfreeSubscription(subscriptionId);
    const decision = decideVerifiedWebhookUpdate({
      event,
      attempt,
      providerSubscription,
    });
    if (decision.kind === 'entitlement' && latestAttempt.id === attempt.id) {
      const subscriptionUpdate = {
        advisor_id: attempt.advisor_id,
        plan: decision.plan,
        status: decision.status,
        current_period_end: decision.periodEnd ?? null,
        provider: 'CASHFREE',
        provider_subscription_id: subscriptionId,
        updated_at: new Date().toISOString(),
      };
      const { error: entitlementError } = await admin
        .from('subscriptions')
        .upsert(subscriptionUpdate, { onConflict: 'advisor_id' });
      if (entitlementError) throw new Error('Entitlement update failed.');
    }
    const { error: attemptUpdateError } = await admin
      .from('payment_subscription_attempts')
      .update({
        status: decision.attemptStatus ?? attempt.status,
        provider_status: decision.providerStatus ?? providerSubscription.subscription_status ?? null,
        last_event_at: event.event_time,
      })
      .eq('id', attempt.id)
      .eq('advisor_id', attempt.advisor_id);
    if (attemptUpdateError) throw new Error('Subscription state update failed.');

    const { data: completed, error: completeError } = await admin.rpc(
      'complete_cashfree_webhook_event',
      { p_event_key: eventKey, p_claim_token: claimToken },
    );
    if (completeError || completed !== true) throw new Error('Webhook lease was lost.');
    return NextResponse.json({ received: true });
  } catch (error) {
    if (error instanceof WebhookValidationError) {
      await admin.rpc('reject_cashfree_webhook_event', {
        p_event_key: eventKey,
        p_claim_token: claimToken,
        p_error_code: 'INVALID_PROVIDER_EVENT',
      });
      return NextResponse.json({ error: 'Invalid webhook event.' }, { status: 400 });
    }
    await admin.rpc('fail_cashfree_webhook_event', {
      p_event_key: eventKey,
      p_claim_token: claimToken,
      p_error_code: 'RETRYABLE_PROCESSING_FAILURE',
      p_retry_after_seconds: 30,
    });
    return NextResponse.json({ error: 'Webhook processing failed.' }, { status: 500 });
  }
}
