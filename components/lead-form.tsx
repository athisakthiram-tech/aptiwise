'use client';
import { useActionState, useState } from 'react';
import { CalendarDays, ChevronLeft, Save } from 'lucide-react';
import Link from 'next/link';
import { Textarea } from '@/components/ui/textarea';
import {
  NativeSelect,
  NativeSelectOption,
} from '@/components/ui/native-select';
import { createLead, type LeadActionState } from '@/app/actions/leads';
import { SubscriptionModal } from '@/components/subscription-modal';
import { leadStages, stageLabels } from '@/lib/supabase/types';
import {
  LeadOptionalFields,
  MoreDetails,
} from '@/components/lead-optional-fields';
export function LeadForm({
  quotaReached = false,
  defaultName = '',
}: {
  quotaReached?: boolean;
  defaultName?: string;
}) {
  const [state, action, pending] = useActionState<LeadActionState, FormData>(
    createLead,
    {},
  );
  const [modalDismissed, setModalDismissed] = useState(false);
  const showSubscription =
    (quotaReached || state.code === 'LEAD_QUOTA_REACHED') && !modalDismissed;
  return (
    <>
      <form
        action={action}
        className="mx-auto max-w-3xl"
        onSubmit={() => setModalDismissed(false)}
      >
        <div className="mb-6">
          <Link
            href="/leads"
            className="mb-2 -ml-1 inline-flex min-h-11 items-center gap-1 px-1 text-sm font-medium text-slate-500 hover:text-slate-900"
          >
            <ChevronLeft className="size-4" /> Back to leads
          </Link>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-950">
            Add a new lead
          </h1>
          <p className="mt-2 text-sm text-slate-500">
            Capture the essentials now. You can add more details later.
          </p>
        </div>
        <div className="surface p-4 sm:p-7">
          <div className="grid gap-5 sm:grid-cols-2">
            <Field label="Full name" required>
              <input
                required
                name="name"
                defaultValue={defaultName}
                autoComplete="name"
                autoCapitalize="words"
                enterKeyHint="next"
                placeholder="e.g. Priya Nair"
                className="native-input"
              />
            </Field>
            <Field label="Phone number" required>
              <input
                required
                name="phone"
                type="tel"
                inputMode="tel"
                autoComplete="tel"
                placeholder="+91 98765 43210"
                className="native-input"
              />
            </Field>
            <Field label="Lead stage" required>
              <NativeSelect className="w-full" name="stage" required>
                {leadStages.map((stage) => (
                  <NativeSelectOption key={stage} value={stage}>
                    {stageLabels[stage]}
                  </NativeSelectOption>
                ))}
              </NativeSelect>
            </Field>
            <Field label="Next follow-up (IST)">
              <div className="relative">
                <CalendarDays className="pointer-events-none absolute left-3 top-1/2 z-10 size-4 -translate-y-1/2 text-slate-400" />
                <input
                  type="datetime-local"
                  name="nextFollowUp"
                  className="native-input pl-10"
                />
              </div>
            </Field>
            <div className="sm:col-span-2">
              <Field label="Notes">
                <Textarea
                  name="notes"
                  rows={5}
                  placeholder="What did you discuss? Any preferences, budget, or concerns?"
                  className="min-h-28 rounded-xl"
                />
              </Field>
            </div>
            <MoreDetails>
              <LeadOptionalFields />
            </MoreDetails>
          </div>
        </div>
        {state.error && (
          <p
            className="mt-4 rounded-xl bg-rose-50 p-3 text-sm text-rose-700"
            role="alert"
          >
            {state.error}
          </p>
        )}
        <div className="mt-5 flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
          <Link href="/leads" className="secondary-button">
            Cancel
          </Link>
          <button
            disabled={pending}
            type="submit"
            className="primary-button flex disabled:opacity-60"
          >
            <Save className="size-4" /> {pending ? 'Saving…' : 'Save lead'}
          </button>
        </div>
      </form>
      <SubscriptionModal
        open={showSubscription}
        onClose={() => setModalDismissed(true)}
      />
    </>
  );
}
function Field({
  label,
  required,
  children,
}: {
  label: string;
  required?: boolean;
  children: React.ReactNode;
}) {
  return (
    <label className="block">
      <span className="mb-2 block text-sm font-medium text-slate-700">
        {label}
        {required && (
          <span className="ml-1 text-rose-500" aria-hidden="true">
            *
          </span>
        )}
      </span>
      {children}
    </label>
  );
}
