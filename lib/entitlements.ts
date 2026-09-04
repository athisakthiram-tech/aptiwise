import type { SupabaseClient } from '@supabase/supabase-js';
import type { Subscription } from '@/lib/supabase/types';

export const FREE_LEAD_LIMIT = 10;

export type LeadEntitlement = {
  leadCount: number;
  freeLimit: number;
  hasUnlimitedLeads: boolean;
  quotaReached: boolean;
};

export async function getLeadEntitlement(
  supabase: SupabaseClient,
  advisorId: string,
  knownLeadCount?: number,
): Promise<LeadEntitlement> {
  const [countResult, subscriptionResult] = await Promise.all([
    knownLeadCount === undefined
      ? supabase
          .from('leads')
          .select('id', { count: 'exact', head: true })
          .eq('advisor_id', advisorId)
      : Promise.resolve({ count: knownLeadCount }),
    supabase
      .from('subscriptions')
      .select('status,current_period_end')
      .eq('advisor_id', advisorId)
      .maybeSingle(),
  ]);
  const subscription = subscriptionResult.data as Pick<
    Subscription,
    'status' | 'current_period_end'
  > | null;
  const hasUnlimitedLeads =
    subscription?.status === 'ACTIVE' &&
    !!subscription.current_period_end &&
    new Date(subscription.current_period_end).getTime() > Date.now();
  const leadCount = countResult.count ?? knownLeadCount ?? 0;
  return {
    leadCount,
    freeLimit: FREE_LEAD_LIMIT,
    hasUnlimitedLeads,
    quotaReached: !hasUnlimitedLeads && leadCount >= FREE_LEAD_LIMIT,
  };
}
