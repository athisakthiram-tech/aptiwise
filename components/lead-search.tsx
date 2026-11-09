'use client';

import { useState } from 'react';
import Link from 'next/link';
import { Search } from 'lucide-react';
import { ContactIcons } from '@/components/contact-actions';
import { StageBadge } from '@/components/stage-badge';
import { dateTimeFormatter } from '@/lib/formatters';
import { filterLeads } from '@/lib/lead-search';
import { stageLabels, type Lead } from '@/lib/supabase/types';

type SearchLead = Pick<
  Lead,
  'id' | 'name' | 'phone' | 'stage' | 'next_follow_up'
>;

export function LeadSearch({ leads }: { leads: SearchLead[] }) {
  const [search, setSearch] = useState('');
  const results = filterLeads(leads, search);
  return (
    <>
      <label className="relative mb-4 block">
        <span className="sr-only">Search leads</span>
        <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-slate-400" />
        <input
          type="search"
          value={search}
          onChange={(event) => setSearch(event.target.value)}
          placeholder="Search by name or phone"
          aria-controls="lead-search-results"
          enterKeyHint="search"
          className="h-11 w-full rounded-xl border border-slate-200 bg-white pl-10 pr-3 text-base outline-none focus:border-teal-600 focus:ring-2 focus:ring-teal-100 md:text-sm"
        />
      </label>
      <p className="sr-only" role="status">
        {results.length} matching leads
      </p>
      <div
        id="lead-search-results"
        className="surface divide-y divide-slate-100 overflow-hidden"
      >
        {results.length ? (
          results.map((lead) => (
            <div
              key={lead.id}
              className="flex items-center gap-2 p-3 hover:bg-slate-50 sm:gap-3 sm:p-5"
            >
              <Link
                href={`/leads/${lead.id}`}
                className="flex min-w-0 flex-1 items-center gap-3 rounded-xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-600"
              >
                <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-slate-100 text-sm font-semibold">
                  {lead.name.slice(0, 2).toUpperCase()}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-semibold">
                    {lead.name}
                  </span>
                  <span className="block truncate text-xs text-slate-500">
                    {lead.phone}
                  </span>
                  <span className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1 sm:hidden">
                    <StageBadge stage={stageLabels[lead.stage]} />
                    <span className="text-xs text-slate-500">
                      {lead.next_follow_up
                        ? dateTimeFormatter.format(new Date(lead.next_follow_up))
                        : 'No follow-up'}
                    </span>
                  </span>
                </span>
                <span className="hidden sm:block">
                  <StageBadge stage={stageLabels[lead.stage]} />
                </span>
                <span className="hidden w-40 text-right text-xs text-slate-500 sm:block">
                  {lead.next_follow_up
                    ? dateTimeFormatter.format(new Date(lead.next_follow_up))
                    : 'No follow-up'}
                </span>
              </Link>
              <ContactIcons name={lead.name} phone={lead.phone} />
            </div>
          ))
        ) : (
          <p className="p-8 text-center text-sm text-slate-500">
            {search.trim()
              ? 'No leads match your search.'
              : 'No leads yet. Add your first lead to get started.'}
          </p>
        )}
      </div>
    </>
  );
}
