import Link from 'next/link';
import {
  AlertCircle,
  ArrowRight,
  CalendarClock,
  Clapperboard,
  FileText,
  Plus,
  Users,
} from 'lucide-react';
import { AppShell } from '@/components/app-shell';
import { ContactIcons } from '@/components/contact-actions';
import { InstallAppCard } from '@/components/pwa';
import { StageBadge } from '@/components/stage-badge';
import { requireAdvisor } from '@/lib/auth';
import { getLeadEntitlement } from '@/lib/entitlements';
import { fullDateFormatter, timeFormatter } from '@/lib/formatters';
import { buildHeaderNotifications } from '@/lib/header-notifications';
import { stageLabels, type Lead } from '@/lib/supabase/types';
export const metadata = {
  title: 'Dashboard',
  robots: { index: false, follow: false },
};

type DashboardLead = Pick<
  Lead,
  'id' | 'name' | 'phone' | 'stage' | 'next_follow_up'
>;

export default async function DashboardPage() {
  const { supabase, user, profile } = await requireAdvisor();
  const now = new Date(),
    todayEnd = new Date(now),
    weekEnd = new Date(now);
  todayEnd.setHours(23, 59, 59, 999);
  weekEnd.setDate(now.getDate() + 7);
  const { data } = await supabase
    .from('leads')
    .select('id,name,phone,stage,next_follow_up')
    .eq('advisor_id', user.id);
  const leads = (data ?? []) as DashboardLead[];
  const entitlement = await getLeadEntitlement(supabase, user.id, leads.length);
  const nowTime = now.getTime(),
    todayEndTime = todayEnd.getTime(),
    weekEndTime = weekEnd.getTime();
  const scheduled = leads.filter(
    (lead) =>
      lead.next_follow_up && new Date(lead.next_follow_up).getTime() >= nowTime,
  );
  const followUps = scheduled
    .sort(
      (a, b) =>
        new Date(a.next_follow_up!).getTime() -
        new Date(b.next_follow_up!).getTime(),
    )
    .slice(0, 4);
  const missed = leads.filter(
    (lead) =>
      lead.next_follow_up &&
      new Date(lead.next_follow_up).getTime() < nowTime &&
      !['CONVERTED', 'NOT_INTERESTED'].includes(lead.stage),
  ).length;
  const name = profile?.full_name ?? user.email?.split('@')[0] ?? 'Advisor';
  const metrics = [
    {
      label: 'Follow-ups Today',
      value: scheduled.filter(
        (lead) => new Date(lead.next_follow_up!).getTime() <= todayEndTime,
      ).length,
      icon: CalendarClock,
    },
    {
      label: 'Follow-ups This Week',
      value: scheduled.filter(
        (lead) => new Date(lead.next_follow_up!).getTime() <= weekEndTime,
      ).length,
      icon: CalendarClock,
    },
    { label: 'Total Leads', value: leads.length, icon: Users },
    {
      label: 'Quotations Pending',
      value: leads.filter((lead) => lead.stage === 'QUOTATION_GIVEN').length,
      icon: FileText,
    },
  ];
  return (
    <AppShell
      title="Dashboard"
      active="dashboard"
      advisorName={name}
      advisorEmail={user.email ?? ''}
      notifications={buildHeaderNotifications(leads, now)}
    >
      <section className="mb-5 flex items-end justify-between gap-4 sm:mb-7">
        <div>
          <p className="eyebrow">{fullDateFormatter.format(now)}</p>
          <h1 className="mt-1 text-2xl font-semibold tracking-[-0.03em] text-slate-950 sm:text-3xl">
            Good morning, {name.split(' ')[0]}
          </h1>
          <p className="mt-2 text-sm text-slate-500">
            Here’s what needs your attention today.
          </p>
          {!entitlement.hasUnlimitedLeads ? (
            <p className="mt-2 text-xs font-medium text-slate-500">
              {Math.min(entitlement.leadCount, entitlement.freeLimit)} of{' '}
              {entitlement.freeLimit} free leads used
            </p>
          ) : null}
        </div>
        <Link
          className="primary-button hidden sm:inline-flex"
          href="/leads/new"
        >
          <Plus className="size-4" />
          Add Lead
        </Link>
      </section>
      <InstallAppCard />
      {missed ? (
        <Link
          href="/follow-ups"
          className="mb-5 flex min-h-12 items-center gap-3 rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm font-semibold text-rose-800 hover:bg-rose-100"
        >
          <AlertCircle className="size-5 shrink-0" />
          <span className="flex-1">
            {missed} missed follow-up{missed === 1 ? '' : 's'}. Call them today.
          </span>
          <ArrowRight className="size-4 shrink-0" />
        </Link>
      ) : null}
      <a
        href={`/story/maker?${new URLSearchParams({ adv: profile?.full_name ?? '' }).toString()}`}
        className="mb-5 flex items-center gap-4 rounded-2xl bg-[#23306B] p-4 text-white shadow-sm hover:bg-[#1C2759] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-600 focus-visible:ring-offset-2 sm:p-5"
      >
        <span className="flex size-12 shrink-0 items-center justify-center rounded-xl bg-[#E9A21A] text-[#23306B]">
          <Clapperboard className="size-6" />
        </span>
        <span className="min-w-0 flex-1">
          <span className="block text-base font-semibold">Make a policy story</span>
          <span className="mt-0.5 block text-sm text-indigo-100">
            A 35-second video of your customer&apos;s future, in Tamil or English, ready for WhatsApp.
          </span>
        </span>
        <ArrowRight className="size-5 shrink-0" />
      </a>
      <section
        aria-label="Quick actions"
        className="mb-5 grid grid-cols-2 gap-3 sm:hidden"
      >
        <Link
          href="/leads/new"
          className="flex h-12 items-center justify-center gap-2 rounded-xl bg-teal-700 text-sm font-semibold text-white"
        >
          <Plus className="size-4" />
          Add Lead
        </Link>
        <Link
          href="/follow-ups"
          className="flex h-12 items-center justify-center gap-2 rounded-xl border border-teal-200 bg-white text-sm font-semibold text-teal-800"
        >
          <CalendarClock className="size-4" />
          Today’s Follow-ups
        </Link>
      </section>
      <section
        className="grid grid-cols-2 gap-3 lg:grid-cols-4"
        aria-label="Lead summary"
      >
        {metrics.map(({ label, value, icon: Icon }) => (
          <article className="surface p-3.5 sm:p-5" key={label}>
            <span className="icon-tile">
              <Icon className="size-4" />
            </span>
            <p className="mt-3 text-2xl font-semibold text-slate-950">
              {value}
            </p>
            <p className="mt-1 text-xs text-slate-500 sm:text-sm">{label}</p>
          </article>
        ))}
      </section>
      <section className="mt-5 surface overflow-hidden sm:mt-7">
        <div className="flex items-center justify-between border-b border-slate-100 p-4 sm:p-5">
          <div>
            <h2 className="font-semibold text-slate-950">Today’s follow-ups</h2>
            <p className="mt-1 text-xs text-slate-500">
              Your next scheduled conversations
            </p>
          </div>
          <Link
            href="/follow-ups"
            className="inline-flex items-center gap-1 text-sm font-medium text-teal-700"
          >
            View all
            <ArrowRight className="size-4" />
          </Link>
        </div>
        {followUps.length ? (
          <div className="divide-y divide-slate-100">
            {followUps.map((lead) => (
              <LeadRow key={lead.id} lead={lead} />
            ))}
          </div>
        ) : (
          <Empty />
        )}
      </section>
    </AppShell>
  );
}
function LeadRow({ lead }: { lead: DashboardLead }) {
  return (
    <div className="flex items-center gap-2 p-3 hover:bg-slate-50 sm:gap-3 sm:p-5">
      <Link
        href={`/leads/${lead.id}`}
        className="flex min-w-0 flex-1 items-center gap-3 rounded-xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-600"
      >
        <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-slate-100 text-sm font-semibold">
          {lead.name
            .split(/\s+/)
            .map((x) => x[0])
            .join('')
            .slice(0, 2)
            .toUpperCase()}
        </span>
        <span className="min-w-0 flex-1">
          <span className="block truncate text-sm font-medium">{lead.name}</span>
          <span className="mt-1 flex flex-wrap items-center gap-2">
            <StageBadge stage={stageLabels[lead.stage]} />
            <span className="text-xs font-medium text-slate-600">
              {lead.next_follow_up
                ? timeFormatter.format(new Date(lead.next_follow_up))
                : '—'}
            </span>
          </span>
        </span>
      </Link>
      <ContactIcons name={lead.name} phone={lead.phone} />
    </div>
  );
}
function Empty() {
  return (
    <div className="p-8 text-center">
      <p className="text-sm font-medium text-slate-700">
        No follow-ups scheduled
      </p>
      <p className="mt-1 text-xs text-slate-500">
        Add a lead to start building your pipeline.
      </p>
    </div>
  );
}
