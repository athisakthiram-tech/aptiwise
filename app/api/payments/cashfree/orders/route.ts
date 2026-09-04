import { NextResponse } from 'next/server';
import { validatePaymentCheckoutRequest } from '@/lib/cashfree/checkout';
import { getCashfreeRuntimeConfig } from '@/lib/cashfree/config';
import { createCashfreeOrder } from '@/lib/cashfree/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { createClient } from '@/lib/supabase/server';

export const dynamic = 'force-dynamic';
const privateHeaders = { 'Cache-Control': 'private, no-store, max-age=0' };

export async function POST(request: Request) {
  const config = getCashfreeRuntimeConfig();
  const supabase = await createClient();
  const { data: { user }, error } = await supabase.auth.getUser();
  const checkout = validatePaymentCheckoutRequest(
    error || !user ? null : user,
    await request.json().catch(() => null),
  );
  if (!checkout.ok) return NextResponse.json(
    { error: checkout.status === 401 ? 'Authentication required.' : 'Choose a valid plan and enter a valid phone number.' },
    { status: checkout.status, headers: privateHeaders },
  );

  const { plan, user: advisor } = checkout;
  const orderId = `aw_order_${crypto.randomUUID().replaceAll('-', '')}`;
  const admin = createAdminClient();
  const { data: attempt, error: insertError } = await admin.from('payment_order_attempts').insert({
    advisor_id: advisor.id, provider: 'CASHFREE', environment: config.databaseEnvironment,
    logical_plan: plan.entitlementPlan, merchant_order_id: orderId, status: 'CREATED',
    expected_amount: plan.amount, currency: plan.currency,
  }).select('id').single();
  if (insertError || !attempt) return NextResponse.json(
    { error: 'Unable to begin secure checkout. Please try again.' },
    { status: 503, headers: privateHeaders },
  );

  try {
    const fullName = typeof advisor.user_metadata?.full_name === 'string' && advisor.user_metadata.full_name.trim()
      ? advisor.user_metadata.full_name.trim() : 'AptiWise Advisor';
    const order = await createCashfreeOrder({
      order_id: orderId, order_amount: plan.amount, order_currency: plan.currency,
      customer_details: { customer_id: advisor.id, customer_name: fullName,
        customer_email: advisor.email, customer_phone: checkout.phone.replace(/^\+91/, '') },
      order_meta: {
        return_url: 'https://aptiwise.org/payment/return?order_id={order_id}',
        notify_url: 'https://aptiwise.org/api/webhooks/cashfree/payments',
      },
      order_note: `${plan.entitlementPlan} AptiWise access`,
    });
    if (order.order_id !== orderId || order.order_amount !== plan.amount ||
      order.order_currency !== plan.currency || !order.payment_session_id) throw new Error('Unexpected provider binding.');
    const { error: updateError } = await admin.from('payment_order_attempts').update({
      provider_order_id: order.cf_order_id, provider_status: order.order_status, status: 'PAYMENT_PENDING',
    }).eq('id', attempt.id).eq('advisor_id', advisor.id).eq('environment', config.databaseEnvironment);
    if (updateError) throw new Error('Unable to persist provider state.');
    return NextResponse.json({ paymentSessionId: order.payment_session_id, mode: config.environment }, { headers: privateHeaders });
  } catch {
    await admin.from('payment_order_attempts').update({ status: 'FAILED' }).eq('id', attempt.id);
    return NextResponse.json({ error: 'Cashfree checkout is temporarily unavailable.' }, { status: 502, headers: privateHeaders });
  }
}
