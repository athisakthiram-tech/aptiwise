import Link from 'next/link';
import {
  CalendarDays,
  Check,
  ChevronLeft,
  Clapperboard,
  MessageCircle,
  Phone,
  X,
} from 'lucide-react';
import { notFound } from 'next/navigation';
import { setLeadStage } from '@/app/actions/leads';
import { AppShell } from '@/components/app-shell';
import { DeleteLeadButton } from '@/components/delete-lead-button';
import { LeadEditor } from '@/components/lead-editor';
import { LeadOptionalDetails } from '@/components/lead-optional-details';
import { StageBadge } from '@/components/stage-badge';
import { requireAdvisor } from '@/lib/auth';
import { dateTimeFormatter } from '@/lib/formatters';
import { telHref, whatsappHref } from '@/lib/phone';
import {
  buildHeaderNotifications,
  type NotificationLead,
} from '@/lib/header-notifications';
import { stageLabels, type Activity, type Lead } from '@/lib/supabase/types';
export default async function LeadDetailsPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const { supabase, user, profile } = await requireAdvisor();
  const [
    { data: leadData },
    { data: activityData },
    { data: notificationData },
  ] = await Promise.all([
    supabase
      .from('leads')
      .select(
  'id,advisor_id,name,phone,stage,next_follow_up,notes,created_at,updated_at,date_of_birth,address,occupation,family_size,monthly_income,previous_lic_policies,other_policies',
)
      .eq('id', id)
      .eq('advisor_id', user.id)
      .maybeSingle(),
    supabase
      .from('activities')
      .select('id,lead_id,advisor_id,activity_type,note,created_at')
      .eq('lead_id', id)
      .eq('advisor_id', user.id)
      .order('created_at', { ascending: false }),
    supabase
      .from('leads')
      .select('id,name,stage,next_follow_up')
      .eq('advisor_id', user.id)
      .not('next_follow_up', 'is', null),
  ]);
  if (!leadData) notFound();
  const lead = leadData as Lead,
    activities = (activityData ?? []) as Activity[];
  return (
    <AppShell
      title="Lead Details"
      active="leads"
      advisorName={profile?.full_name ?? user.email?.split('@')[0] ?? 'Advisor'}
      advisorEmail={user.email ?? ''}
      notifications={buildHeaderNotifications(
        (notificationData ?? []) as NotificationLead[],
      )}
    >
      <Link
        href="/leads"
        className="mb-3 -ml-1 inline-flex min-h-11 items-center gap-1 px-1 text-sm font-medium text-slate-500"
      >
        <ChevronLeft className="size-4" />
        Back to leads
      </Link>
      <div className="surface mb-5 p-5 sm:p-7">
        <div className="flex items-start gap-4">
          <span className="flex size-14 shrink-0 items-center justify-center rounded-full bg-teal-50 text-lg font-semibold text-teal-800">
            {lead.name.slice(0, 2).toUpperCase()}
          </span>
          <div className="min-w-0 flex-1">
            <h1 className="break-words text-2xl font-semibold text-slate-950">
              {lead.name}
            </h1>
            <p className="mt-0.5 text-sm text-slate-500">{lead.phone}</p>
            <div className="mt-2">
              <StageBadge stage={stageLabels[lead.stage]} />
            </div>
          </div>
        </div>
        <div className="mt-5 grid grid-cols-3 gap-2 sm:flex sm:justify-end">
          <a href={telHref(lead.phone)} className="primary-button flex min-w-0 px-2 sm:px-4">
            <Phone className="size-4 shrink-0" />
            Call
          </a>
          <a
            href={whatsappHref(lead.phone)}
            target="_blank"
            rel="noopener noreferrer"
            className="flex h-11 min-w-0 items-center justify-center gap-2 rounded-xl bg-emerald-600 px-2 text-sm font-semibold text-white hover:bg-emerald-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 focus-visible:ring-offset-2 sm:px-4"
          >
            <MessageCircle className="size-4 shrink-0" />
            WhatsApp
          </a>
          <a
            href={`/story/maker?${new URLSearchParams({
              name: lead.name,
              adv: profile?.full_name ?? '',
            }).toString()}`}
            className="secondary-button min-w-0 gap-2 px-2 sm:px-4"
          >
            <Clapperboard className="size-4 shrink-0" />
            Story
          </a>
        </div>
        <div className="mt-5 flex flex-wrap gap-2 border-t border-slate-100 pt-5">
          <form action={setLeadStage}>
            <input type="hidden" name="id" value={lead.id} />
            <input type="hidden" name="stage" value="CONVERTED" />
            <button className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-emerald-50 px-4 text-sm font-semibold text-emerald-700">
              <Check className="size-4" />
              Mark Converted
            </button>
          </form>
          <form action={setLeadStage}>
            <input type="hidden" name="id" value={lead.id} />
            <input type="hidden" name="stage" value="NOT_INTERESTED" />
            <button className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-slate-100 px-4 text-sm font-semibold text-slate-600">
              <X className="size-4" />
              Not Interested
            </button>
          </form>
          <DeleteLeadButton id={lead.id} name={lead.name} />
        </div>
      </div>
      <LeadEditor lead={lead} />
      <section
        className="surface mt-5 p-5 sm:p-7"
        aria-label="Additional lead details"
      >
        <h2 className="font-semibold">Additional details</h2>
        <LeadOptionalDetails lead={lead} />
      </section>
      <div className="mt-5 surface p-5 sm:p-7">
        <h2 className="font-semibold">Activity history</h2>
        {activities.length ? (
          <div className="mt-4 space-y-4">
            {activities.map((activity) => (
              <div key={activity.id} className="flex gap-3">
                <span className="mt-1.5 size-2 shrink-0 rounded-full bg-teal-600" />
                <div>
                  <p className="text-sm font-medium">
                    {activity.note || activity.activity_type}
                  </p>
                  <p className="mt-1 flex items-center gap-1 text-xs text-slate-500">
                    <CalendarDays className="size-3" />
                    {dateTimeFormatter.format(new Date(activity.created_at))}
                  </p>
                </div>
              </div>
            ))}
          </div>
        ) : (
          <p className="mt-3 text-sm text-slate-500">
            No activity recorded yet.
          </p>
        )}
      </div>
    </AppShell>
  );
}
