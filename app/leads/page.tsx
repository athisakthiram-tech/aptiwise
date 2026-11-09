import Link from 'next/link';
import { Plus } from 'lucide-react';
import { AppShell } from '@/components/app-shell';
import { LeadSearch } from '@/components/lead-search';
import { requireAdvisor } from '@/lib/auth';
import { buildHeaderNotifications } from '@/lib/header-notifications';
import { type Lead } from '@/lib/supabase/types';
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
      <LeadSearch leads={leads} />
      <Link
        href="/leads/new"
        className="primary-button fixed bottom-[calc(5.25rem+env(safe-area-inset-bottom))] right-4 z-30 flex rounded-full shadow-lg sm:hidden"
      >
        <Plus className="size-4" />
        Add Lead
      </Link>
    </AppShell>
  );
}
