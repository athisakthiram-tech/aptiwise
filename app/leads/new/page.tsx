import { AppShell } from '@/components/app-shell';
import { LeadForm } from '@/components/lead-form';
import { requireAdvisor } from '@/lib/auth';
import { getLeadEntitlement } from '@/lib/entitlements';
import {
  buildHeaderNotifications,
  type NotificationLead,
} from '@/lib/header-notifications';

export default async function AddLeadPage() {
  const { supabase, user, profile } = await requireAdvisor();
  const { data } = await supabase
    .from('leads')
    .select('id,name,stage,next_follow_up')
    .eq('advisor_id', user.id);
  const leads = (data ?? []) as NotificationLead[];
  const entitlement = await getLeadEntitlement(supabase, user.id, leads.length);
  return (
    <AppShell
      title="Add Lead"
      active="add"
      advisorName={profile?.full_name ?? user.email?.split('@')[0] ?? 'Advisor'}
      advisorEmail={user.email ?? ''}
      notifications={buildHeaderNotifications(leads)}
    >
      <LeadForm quotaReached={entitlement.quotaReached} />
    </AppShell>
  );
}
