import { ageFromDob } from '@/lib/lead-details';
import type { Lead } from '@/lib/supabase/types';

export function LeadOptionalDetails({ lead }: { lead: Lead }) {
  const age = ageFromDob(lead.date_of_birth);
  const fields = [
  [
    'Date of birth',
    lead.date_of_birth
      ? new Intl.DateTimeFormat('en-IN', {
          dateStyle: 'medium',
          timeZone: 'UTC',
        }).format(new Date(`${lead.date_of_birth}T00:00:00Z`))
      : null,
  ],
  ['Age', age === null ? null : `${age} years`],
  ['Address', lead.address],
  ['Family size', lead.family_size],
  ['Occupation', lead.occupation],
  [
    'Monthly income',
    lead.monthly_income == null
      ? null
      : new Intl.NumberFormat('en-IN', {
          style: 'currency',
          currency: 'INR',
        }).format(lead.monthly_income),
  ],
  ['Previous LIC policies', lead.previous_lic_policies],
  ['Other savings', lead.other_policies],
];
  return (
    <dl className="mt-5 grid gap-4 text-sm sm:grid-cols-2">
      {fields.map(([label, value]) => (
        <div key={label}>
          <dt className="font-medium text-slate-500">{label}</dt>
          <dd className="mt-1 whitespace-pre-wrap break-words">
            {value ?? 'Not provided'}
          </dd>
        </div>
      ))}
    </dl>
  );
}
