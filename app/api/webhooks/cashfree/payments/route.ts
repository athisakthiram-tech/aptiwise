import { NextResponse } from 'next/server';
import { getCashfreeRuntimeConfig } from '@/lib/cashfree/config';
import { isSupportedCashfreePaymentWebhookVersion, parseCashfreePaymentWebhook } from '@/lib/cashfree/pg-webhook';
import { getCashfreeOrder, getCashfreeOrderPayments, getCashfreeWebhookSigningSecret } from '@/lib/cashfree/server';
import { getCashfreeWebhookEventKey, namespaceCashfreeWebhookEventKey, sha256Hex, verifyCashfreeWebhookSignature } from '@/lib/cashfree/security';
import { createAdminClient } from '@/lib/supabase/admin';

export const dynamic = 'force-dynamic';

export async function POST(request: Request) {
  const config = getCashfreeRuntimeConfig();
  const rawBody = await request.text();
  const signature = request.headers.get('x-webhook-signature');
  const timestamp = request.headers.get('x-webhook-timestamp');
  if (!signature || !timestamp || !isSupportedCashfreePaymentWebhookVersion(request.headers.get('x-webhook-version')) ||
    !(await verifyCashfreeWebhookSignature({ timestamp, rawBody, signature, secret: getCashfreeWebhookSigningSecret() })))
    return NextResponse.json({ error: 'Invalid webhook.' }, { status: 400 });

  let event: ReturnType<typeof parseCashfreePaymentWebhook>;
  try { event = parseCashfreePaymentWebhook(JSON.parse(rawBody)); }
  catch { return NextResponse.json({ error: 'Invalid webhook.' }, { status: 400 }); }
  const orderId = event.data.order.order_id;
  const admin = createAdminClient();
  const hash = await sha256Hex(rawBody);
  const eventKey = namespaceCashfreeWebhookEventKey(getCashfreeWebhookEventKey(request.headers.get('x-idempotency-key'), hash), config.environment);
  const { data: claims, error: claimError } = await admin.rpc('claim_cashfree_webhook_event', {
    p_event_key: eventKey, p_event_type: event.type, p_provider_subscription_id: orderId,
    p_payload_hash: hash, p_provider_event_at: event.event_time, p_lease_seconds: 120,
  });
  const claim = Array.isArray(claims) ? claims[0] : claims;
  if (claimError) return NextResponse.json({ error: 'Webhook unavailable.' }, { status: 503 });
  if (!claim?.payload_matches) return NextResponse.json({ error: 'Invalid webhook identity.' }, { status: 400 });
  if (!claim.claimed) return claim.current_status === 'PROCESSED' || claim.current_status === 'REJECTED'
    ? NextResponse.json({ received: true }) : NextResponse.json({ error: 'Webhook processing is already in progress.' }, { status: 409 });

  const token = claim.current_claim_token as string;
  try {
    const { data: attempt, error } = await admin.from('payment_order_attempts').select('*')
      .eq('provider', 'CASHFREE').eq('environment', config.databaseEnvironment).eq('merchant_order_id', orderId).maybeSingle();
    if (error || !attempt) throw new Error('Unknown order binding.');
    const [order, payments] = await Promise.all([getCashfreeOrder(orderId), getCashfreeOrderPayments(orderId)]);
    const payment = payments.find((item) => item.cf_payment_id === event.data.payment.cf_payment_id);
    const providerValid = order.order_id === orderId && order.customer_details.customer_id === attempt.advisor_id &&
      order.order_amount === attempt.expected_amount &&
      order.order_currency === attempt.currency && payment?.payment_status === event.data.payment.payment_status &&
      payment.payment_amount === attempt.expected_amount && payment.payment_currency === attempt.currency;
    if (!providerValid) throw new Error('Provider verification failed.');
    const paymentTime = payment.payment_time ?? event.event_time;
    const { data: rows, error: applyError } = await admin.rpc('apply_cashfree_pg_payment', {
      p_event_key: eventKey, p_claim_token: token, p_attempt_id: attempt.id, p_merchant_order_id: orderId,
      p_provider_payment_id: payment.cf_payment_id, p_provider_event_at: event.event_time,
      p_payment_status: payment.payment_status, p_payment_amount: payment.payment_amount,
      p_payment_currency: payment.payment_currency, p_payment_time: paymentTime,
    });
    const applied = Array.isArray(rows) ? rows[0] : rows;
    if (applyError || !applied || !['APPLIED', 'DUPLICATE_PAYMENT'].includes(applied.outcome)) throw new Error('Atomic application failed.');
    return NextResponse.json({ received: true });
  } catch {
    await admin.rpc('fail_cashfree_webhook_event', { p_event_key: eventKey, p_claim_token: token,
      p_error_code: 'RETRYABLE_PROCESSING_FAILURE', p_retry_after_seconds: 30 });
    return NextResponse.json({ error: 'Webhook processing failed.' }, { status: 500 });
  }
}
