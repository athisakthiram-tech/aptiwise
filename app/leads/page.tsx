import Link from 'next/link';
import { Plus, Search } from 'lucide-react';
import { AppShell } from '@/components/app-shell';
import { StageBadge } from '@/components/stage-badge';
import { requireAdvisor } from '@/lib/auth';
import { dateTimeFormatter } from '@/lib/formatters';
import { buildHeaderNotifications } from '@/lib/header-notifications';
import { stageLabels, type Lead } from '@/lib/supabase/types';
export default async function LeadsPage() {
  const { supabase, user, profile } = await requireAdvisor();
  const { data } = await supabase
    .from('leads')
    .select('id,name,phone,stage,next_follow_up')
    .eq('advisor_id', user.id)
    .order('created_at', { ascending: false });
  const leads = (data ?? []) as Pick<
    Lead,
    'id' | 'name' | 'phone' | 'stage' | 'next_follow_up'
  >[];
  const name = profile?.full_name ?? user.email?.split('@')[0] ?? 'Advisor';
  return (
    <AppShell
      title="Leads"
      active="leads"
      advisorName={name}
      advisorEmail={user.email ?? ''}
      notifications={buildHeaderNotifications(leads)}
    >
      <div className="mb-6 flex items-end justify-between gap-4">
        <div>
          <p className="eyebrow">Your pipeline</p>
          <h1 className="mt-1 text-2xl font-semibold text-slate-950">
            All leads
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            {leads.length} lead{leads.length === 1 ? '' : 's'}
          </p>
        </div>
        <Link href="/leads/new" className="primary-button hidden sm:flex">
          <Plus className="size-4" />
          Add Lead
        </Link>
      </div>
      <label className="relative mb-4 block">
        <span className="sr-only">Search leads</span>
        <Search className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-slate-400" />
        <input
          placeholder="Search by name or phone"
          className="h-11 w-full rounded-xl border border-slate-200 bg-white pl-10 pr-3 text-sm outline-none focus:border-teal-600"
        />
      </label>
      <div className="surface divide-y divide-slate-100 overflow-hidden">
        {leads.length ? (
          leads.map((lead) => (
            <Link
              key={lead.id}
              href={`/leads/${lead.id}`}
              className="flex flex-wrap items-center gap-3 p-4 hover:bg-slate-50 sm:flex-nowrap sm:p-5"
            >
              <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-slate-100 text-sm font-semibold">
                {lead.name.slice(0, 2).toUpperCase()}
              </span>
              <span className="min-w-0 flex-1">
                <span className="block truncate text-sm font-semibold">
                  {lead.name}
                </span>
                <span className="block text-xs text-slate-500">
                  {lead.phone}
                </span>
              </span>
              <StageBadge stage={stageLabels[lead.stage]} />
              <span className="ml-[52px] w-full text-xs text-slate-500 sm:ml-0 sm:w-40 sm:text-right">
                {lead.next_follow_up
                  ? dateTimeFormatter.format(new Date(lead.next_follow_up))
                  : 'No follow-up'}
              </span>
            </Link>
          ))
        ) : (
          <p className="p-8 text-center text-sm text-slate-500">
            No leads yet. Add your first lead to get started.
          </p>
        )}
      </div>
      <Link
        href="/leads/new"
        className="primary-button fixed bottom-20 right-4 z-30 flex shadow-lg sm:hidden"
      >
        <Plus className="size-4" />
        Add Lead
      </Link>
    </AppShell>
  );
}
