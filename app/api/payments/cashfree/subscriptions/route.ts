import { NextResponse } from 'next/server';
import { createCashfreeSubscription } from '@/lib/cashfree/server';
import { validateSubscriptionCheckoutRequest } from '@/lib/cashfree/checkout';
import { getEarliestCashfreeFirstChargeTime } from '@/lib/cashfree/schedule';
import { getCashfreeRuntimeConfig } from '@/lib/cashfree/config';
import { createAdminClient } from '@/lib/supabase/admin';
import { createClient } from '@/lib/supabase/server';

export const dynamic = 'force-dynamic';

const privateHeaders = { 'Cache-Control': 'private, no-store, max-age=0' };

export async function POST(request: Request) {
  const cashfree = getCashfreeRuntimeConfig();
  const supabase = await createClient();
  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();
  const input = await request.json().catch(() => null);
  const checkout = validateSubscriptionCheckoutRequest(
    authError || !user ? null : user,
    input,
    cashfree,
  );
  if (!checkout.ok && checkout.status === 401) {
    return NextResponse.json(
      { error: 'Authentication required.' },
      { status: 401, headers: privateHeaders },
    );
  }

  if (!checkout.ok) {
    return NextResponse.json(
      { error: 'Choose a valid plan and enter a valid phone number.' },
      { status: 400, headers: privateHeaders },
    );
  }
  const { plan, user: authenticatedUser } = checkout;

  const admin = createAdminClient();
  const subscriptionId = `aw_${crypto.randomUUID().replaceAll('-', '')}`;
  const attempt = {
    advisor_id: authenticatedUser.id,
    provider: 'CASHFREE',
    environment: cashfree.databaseEnvironment,
    logical_plan: plan.entitlementPlan,
    provider_plan_id: plan.cashfreePlanId,
    provider_subscription_id: subscriptionId,
    status: 'CREATED',
    expected_amount: plan.amount,
    currency: plan.currency,
    interval_type: plan.intervalType,
    intervals: plan.intervals,
  };
  const { error: attemptError } = await admin
    .from('payment_subscription_attempts')
    .insert(attempt);
  if (attemptError) {
    return NextResponse.json(
      { error: 'Unable to begin the secure checkout. Please try again.' },
      { status: 503, headers: privateHeaders },
    );
  }

  try {
    const fullName =
      typeof authenticatedUser.user_metadata?.full_name === 'string' &&
      authenticatedUser.user_metadata.full_name.trim()
        ? authenticatedUser.user_metadata.full_name.trim()
        : 'AptiWise Advisor';
    const expires = new Date();
    expires.setUTCFullYear(expires.getUTCFullYear() + 10);
    const created = await createCashfreeSubscription({
      subscription_id: subscriptionId,
      customer_details: {
        customer_name: fullName,
        customer_email: authenticatedUser.email,
        customer_phone: checkout.phone.replace(/^\+91/, ''),
      },
      plan_details: { plan_id: plan.cashfreePlanId },
      authorization_details: {
        authorization_amount: 1,
        authorization_amount_refund: true,
      },
      subscription_meta: {
        return_url: 'https://aptiwise.org/payment/return',
        notification_channel: ['EMAIL'],
      },
      subscription_first_charge_time: getEarliestCashfreeFirstChargeTime(),
      subscription_expiry_time: expires.toISOString(),
    });

    if (
      created.subscription_id !== subscriptionId ||
      created.plan_details.plan_id !== plan.cashfreePlanId ||
      !created.subscription_session_id
    ) {
      throw new Error('Cashfree returned an unexpected subscription binding.');
    }
    const { error: updateError } = await admin
      .from('payment_subscription_attempts')
      .update({
        status: 'AUTH_PENDING',
        provider_status: created.subscription_status ?? null,
      })
      .eq('provider_subscription_id', subscriptionId)
      .eq('environment', cashfree.databaseEnvironment)
      .eq('advisor_id', authenticatedUser.id);
    if (updateError) throw new Error('Unable to persist provider checkout state.');

    return NextResponse.json(
      {
        subscriptionSessionId: created.subscription_session_id,
        mode: cashfree.environment,
      },
      { headers: privateHeaders },
    );
  } catch {
    await admin
      .from('payment_subscription_attempts')
      .update({ status: 'FAILED' })
      .eq('provider_subscription_id', subscriptionId)
      .eq('environment', cashfree.databaseEnvironment)
      .eq('advisor_id', authenticatedUser.id);
    return NextResponse.json(
      { error: 'Cashfree checkout is temporarily unavailable.' },
      { status: 502, headers: privateHeaders },
    );
  }
}
