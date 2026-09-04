import { NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { getCashfreeRuntimeConfig } from '@/lib/cashfree/config';

export const dynamic = 'force-dynamic';

export async function GET() {
  const cashfree = getCashfreeRuntimeConfig();
  const supabase = await createClient();
  const {
    data: { user },
    error,
  } = await supabase.auth.getUser();
  if (error || !user) {
    return NextResponse.json(
      { error: 'Authentication required.' },
      { status: 401, headers: { 'Cache-Control': 'private, no-store' } },
    );
  }
  const [
    { data: subscription, error: subscriptionError },
    { data: attempt, error: attemptError },
  ] = await Promise.all([
    supabase
      .from('subscriptions')
      .select('plan,status,current_period_end')
      .eq('advisor_id', user.id)
      .maybeSingle(),
    supabase
      .from('payment_subscription_attempts')
      .select('logical_plan,status,provider_status,created_at')
      .eq('advisor_id', user.id)
      .eq('environment', cashfree.databaseEnvironment)
      .order('created_at', { ascending: false })
      .limit(1)
      .maybeSingle(),
  ]);
  if (subscriptionError || attemptError) {
    return NextResponse.json(
      { error: 'Payment status is temporarily unavailable. Please try again.' },
      { status: 503, headers: { 'Cache-Control': 'private, no-store' } },
    );
  }
  return NextResponse.json(
    { subscription, attempt },
    { headers: { 'Cache-Control': 'private, no-store, max-age=0' } },
  );
}
