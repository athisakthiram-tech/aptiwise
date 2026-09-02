import type { Metadata } from 'next';
import Link from 'next/link';
import { Clock, Phone } from 'lucide-react';
import { AppShell } from '@/components/app-shell';
import { StageBadge } from '@/components/stage-badge';
import { requireAdvisor } from '@/lib/auth';
import { dateTimeFormatter } from '@/lib/formatters';
import { buildHeaderNotifications } from '@/lib/header-notifications';
import { stageLabels, type Lead } from '@/lib/supabase/types';
export const metadata: Metadata = {
  title: 'Follow-ups',
  robots: { index: false, follow: false },
};
export default async function FollowUpsPage() {
  const { supabase, user, profile } = await requireAdvisor();
  const now = new Date(),
    weekEnd = new Date(now);
  weekEnd.setDate(now.getDate() + 7);
  const { data } = await supabase
    .from('leads')
    .select('id,name,phone,stage,next_follow_up')
    .eq('advisor_id', user.id)
    .not('next_follow_up', 'is', null)
    .lte('next_follow_up', weekEnd.toISOString())
    .order('next_follow_up');
  const notificationLeads = (data ?? []) as Pick<
    Lead,
    'id' | 'name' | 'phone' | 'stage' | 'next_follow_up'
  >[];
  const leads = notificationLeads.filter(
    (lead) => lead.next_follow_up && new Date(lead.next_follow_up) >= now,
  );
  return (
    <AppShell
      title="Follow-ups"
      active="followups"
      advisorName={profile?.full_name ?? user.email?.split('@')[0] ?? 'Advisor'}
      advisorEmail={user.email ?? ''}
      notifications={buildHeaderNotifications(notificationLeads, now)}
    >
      <div className="mb-6">
        <p className="eyebrow">Stay on track</p>
        <h1 className="mt-1 text-2xl font-semibold text-slate-950">
          Upcoming follow-ups
        </h1>
        <p className="mt-1 text-sm text-slate-500">
          Your scheduled conversations for the next seven days.
        </p>
      </div>
      <div className="surface divide-y divide-slate-100 overflow-hidden">
        {leads.length ? (
          leads.map((lead) => (
            <div
              key={lead.id}
              className="flex flex-wrap items-center gap-3 p-4 sm:flex-nowrap sm:p-5"
            >
              <span className="flex size-10 items-center justify-center rounded-full bg-slate-100 text-sm font-semibold">
                {lead.name.slice(0, 2).toUpperCase()}
              </span>
              <Link href={`/leads/${lead.id}`} className="min-w-0 flex-1">
                <span className="block text-sm font-semibold">{lead.name}</span>
                <span className="block text-xs text-slate-500">
                  {lead.phone}
                </span>
              </Link>
              <StageBadge stage={stageLabels[lead.stage]} />
              <span className="flex items-center gap-1 text-sm font-medium">
                <Clock className="size-4 text-slate-400" />
                {lead.next_follow_up &&
                  dateTimeFormatter.format(new Date(lead.next_follow_up))}
              </span>
              <a
                href={`tel:${lead.phone}`}
                className="action-icon"
                aria-label={`Call ${lead.name}`}
              >
                <Phone className="size-4" />
              </a>
            </div>
          ))
        ) : (
          <p className="p-8 text-center text-sm text-slate-500">
            No follow-ups scheduled for the next seven days.
          </p>
        )}
      </div>
    </AppShell>
  );
}
