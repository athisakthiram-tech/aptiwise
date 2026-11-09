import type { Metadata } from 'next';
import Link from 'next/link';
import { AlertCircle, Clock } from 'lucide-react';
import { AppShell } from '@/components/app-shell';
import { ContactIcons } from '@/components/contact-actions';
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
  type FollowUpLead = (typeof notificationLeads)[number];
  const leads = notificationLeads.filter(
    (lead) => lead.next_follow_up && new Date(lead.next_follow_up) >= now,
  );
  // Missed follow-ups stay visible until the advisor reschedules them or closes the lead.
  const overdue = notificationLeads.filter(
    (lead) =>
      lead.next_follow_up &&
      new Date(lead.next_follow_up) < now &&
      !['CONVERTED', 'NOT_INTERESTED'].includes(lead.stage),
  );
  const row = (lead: FollowUpLead, late = false) => (
    <div key={lead.id} className="flex items-center gap-2 p-3 sm:gap-3 sm:p-5">
      <Link
        href={`/leads/${lead.id}`}
        className="flex min-w-0 flex-1 items-center gap-3 rounded-xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-600"
      >
        <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-slate-100 text-sm font-semibold">
          {lead.name.slice(0, 2).toUpperCase()}
        </span>
        <span className="min-w-0 flex-1">
          <span className="block truncate text-sm font-semibold">{lead.name}</span>
          <span
            className={`mt-0.5 flex items-center gap-1 text-xs font-medium ${late ? 'text-rose-600' : 'text-slate-600'}`}
          >
            <Clock className="size-3.5 shrink-0" />
            {lead.next_follow_up &&
              dateTimeFormatter.format(new Date(lead.next_follow_up))}
          </span>
          <span className="mt-1.5 block sm:hidden">
            <StageBadge stage={stageLabels[lead.stage]} />
          </span>
        </span>
        <span className="hidden sm:block">
          <StageBadge stage={stageLabels[lead.stage]} />
        </span>
      </Link>
      <ContactIcons name={lead.name} phone={lead.phone} />
    </div>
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
          Follow-ups
        </h1>
        <p className="mt-1 text-sm text-slate-500">
          Missed follow-ups first, then the next seven days.
        </p>
      </div>
      {overdue.length ? (
        <section aria-labelledby="overdue-heading" className="mb-5">
          <h2
            id="overdue-heading"
            className="mb-2 flex items-center gap-2 text-sm font-semibold text-rose-700"
          >
            <AlertCircle className="size-4" />
            Missed ({overdue.length})
          </h2>
          <div className="surface divide-y divide-slate-100 overflow-hidden border-rose-200">
            {overdue.map((lead) => row(lead, true))}
          </div>
        </section>
      ) : null}
      <section aria-label="Upcoming follow-ups">
        {overdue.length ? (
          <h2 className="mb-2 text-sm font-semibold text-slate-700">Upcoming</h2>
        ) : null}
        <div className="surface divide-y divide-slate-100 overflow-hidden">
          {leads.length ? (
            leads.map((lead) => row(lead))
          ) : (
            <p className="p-8 text-center text-sm text-slate-500">
              No follow-ups scheduled for the next seven days.
            </p>
          )}
        </div>
      </section>
    </AppShell>
  );
}
