'use client';
import { useActionState, useState } from 'react';
import { CalendarDays, Save } from 'lucide-react';
import { updateLead, type LeadActionState } from '@/app/actions/leads';
import {
  NativeSelect,
  NativeSelectOption,
} from '@/components/ui/native-select';
import { Textarea } from '@/components/ui/textarea';
import { leadStages, stageLabels, type Lead } from '@/lib/supabase/types';
import { LeadOptionalFields } from '@/components/lead-optional-fields';

function localDateTime(value: Date) {
  const offset = value.getTimezoneOffset();
  return new Date(value.getTime() - offset * 60000).toISOString().slice(0, 16);
}
export function LeadEditor({ lead }: { lead: Lead }) {
  const [followUp, setFollowUp] = useState(
    lead.next_follow_up ? localDateTime(new Date(lead.next_follow_up)) : '',
  );
  const [state, action, pending] = useActionState<
    LeadActionState & { success?: string },
    FormData
  >(updateLead, {});
  const choose = (months: number, days = 0) => {
    const date = new Date();
    if (months) date.setMonth(date.getMonth() + months);
    if (days) date.setDate(date.getDate() + days);
    date.setHours(10, 0, 0, 0);
    setFollowUp(localDateTime(date));
  };
  return (
    <form action={action} className="surface p-5 sm:p-7">
      <input type="hidden" name="id" value={lead.id} />
      <div className="mb-6">
        <h2 className="font-semibold text-slate-950">Lead details</h2>
        <p className="mt-1 text-xs text-slate-500">
          Update contact details, stage, follow-up, and notes.
        </p>
      </div>
      <div className="grid gap-5 sm:grid-cols-2">
        <Field label="Name">
          <input
            name="name"
            className="native-input"
            required
            minLength={2}
            maxLength={120}
            defaultValue={lead.name}
          />
        </Field>
        <Field label="Phone">
          <input
            name="phone"
            className="native-input"
            required
            minLength={7}
            maxLength={24}
            defaultValue={lead.phone}
          />
        </Field>
        <Field label="Stage">
          <NativeSelect
            className="w-full"
            name="stage"
            defaultValue={lead.stage}
          >
            {leadStages.map((stage) => (
              <NativeSelectOption key={stage} value={stage}>
                {stageLabels[stage]}
              </NativeSelectOption>
            ))}
          </NativeSelect>
        </Field>
        <Field label="Next follow-up">
          <div className="relative">
            <CalendarDays className="pointer-events-none absolute left-3 top-1/2 z-10 size-4 -translate-y-1/2 text-slate-400" />
            <input
              name="nextFollowUp"
              type="datetime-local"
              className="native-input pl-10"
              value={followUp}
              onChange={(event) => setFollowUp(event.target.value)}
            />
          </div>
        </Field>
        <div className="sm:col-span-2">
          <span className="mb-2 block text-sm font-medium text-slate-700">
            Quick follow-up
          </span>
          <div className="flex flex-wrap gap-2">
            <Quick onClick={() => choose(0, 1)}>Tomorrow</Quick>
            <Quick onClick={() => choose(0, 7)}>1 Week</Quick>
            <Quick onClick={() => choose(1)}>1 Month</Quick>
            <Quick onClick={() => choose(3)}>3 Months</Quick>
            <Quick
              onClick={() =>
                document.getElementsByName('nextFollowUp')[0]?.focus()
              }
            >
              Custom Date
            </Quick>
          </div>
        </div>
        <div className="sm:col-span-2">
          <Field label="Notes">
            <Textarea
              name="notes"
              rows={5}
              maxLength={5000}
              defaultValue={lead.notes}
              className="min-h-28 rounded-xl"
            />
          </Field>
        </div>
      </div>
      <div className="mt-5 grid gap-5 sm:grid-cols-2">
        <LeadOptionalFields lead={lead} />
      </div>
      {state.error && (
        <p
          className="mt-4 rounded-xl bg-rose-50 p-3 text-sm text-rose-700"
          role="alert"
        >
          {state.error}
        </p>
      )}
      {state.success && (
        <output className="mt-4 block rounded-xl bg-emerald-50 p-3 text-sm text-emerald-700">
          {state.success}
        </output>
      )}
      <div className="mt-5 flex justify-end">
        <button
          disabled={pending}
          className="primary-button flex disabled:opacity-60"
        >
          <Save className="size-4" />
          {pending ? 'Saving…' : 'Save changes'}
        </button>
      </div>
    </form>
  );
}
function Field({
  label,
  children,
}: {
  label: string;
  children: React.ReactNode;
}) {
  return (
    <label className="block">
      <span className="mb-2 block text-sm font-medium text-slate-700">
        {label}
      </span>
      {children}
    </label>
  );
}
function Quick({
  children,
  onClick,
}: {
  children: React.ReactNode;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="rounded-full border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-600 hover:border-teal-200 hover:bg-teal-50 hover:text-teal-800"
    >
      {children}
    </button>
  );
}
