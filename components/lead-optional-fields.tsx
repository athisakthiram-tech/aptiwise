'use client';

import { useState } from 'react';
import { ageFromDob, todayInIndia } from '@/lib/lead-details';
import type { Lead } from '@/lib/supabase/types';

export function LeadOptionalFields({ lead }: { lead?: Lead }) {
  const [dob, setDob] = useState(lead?.date_of_birth ?? '');
  const age = ageFromDob(dob);

  return (
    <>
      {/* Date of Birth + calculated Age */}
      <label className="block">
        <span className="mb-2 block text-sm font-medium text-slate-700">
          Date of birth (optional)
        </span>

        <input
          type="date"
          name="date_of_birth"
          value={dob}
          onChange={(event) => setDob(event.target.value)}
          max={todayInIndia()}
          className="native-input"
        />

        <span
          className="mt-1 block text-sm text-slate-500"
          aria-live="polite"
        >
          Age: {age === null ? '—' : `${age} years`}
        </span>
      </label>

      {/* Address */}
      <label className="block sm:col-span-2">
        <span className="mb-2 block text-sm font-medium text-slate-700">
          Address (optional)
        </span>

        <textarea
          name="address"
          rows={3}
          maxLength={5000}
          defaultValue={lead?.address ?? ''}
          className="native-input h-auto min-h-24"
        />
      </label>

      {/* Family Size */}
      <label className="block">
        <span className="mb-2 block text-sm font-medium text-slate-700">
          Family size (optional)
        </span>

        <input
          type="number"
          name="family_size"
          min="1"
          max="2147483647"
          step="1"
          defaultValue={lead?.family_size ?? ''}
          className="native-input"
        />
      </label>
      <label className="block">
  <span className="mb-2 block text-sm font-medium text-slate-700">
    Occupation (optional)
  </span>

  <input
    type="text"
    name="occupation"
    maxLength={200}
    defaultValue={lead?.occupation ?? ''}
    className="native-input"
    placeholder="e.g. Teacher, Business owner"
  />
</label>

     <label className="block">
  <span className="mb-2 block text-sm font-medium text-slate-700">
    Monthly income (INR, optional)
  </span>

  <input
    type="number"
    name="monthly_income"
    min="0"
    max="999999999999.99"
    step="0.01"
    defaultValue={lead?.monthly_income ?? ''}
    className="native-input"
    placeholder="e.g. 50000"
  />
</label>

      {/* Previous LIC Policies */}
      <label className="block sm:col-span-2">
        <span className="mb-2 block text-sm font-medium text-slate-700">
          Previous LIC policies (optional)
        </span>

        <textarea
          name="previous_lic_policies"
          rows={3}
          maxLength={5000}
          defaultValue={lead?.previous_lic_policies ?? ''}
          className="native-input h-auto min-h-24"
        />
      </label>

      {/* Other Savings */}
      <label className="block sm:col-span-2">
        <span className="mb-2 block text-sm font-medium text-slate-700">
          Other savings (optional)
        </span>

        <textarea
          name="other_policies"
          rows={3}
          maxLength={5000}
          defaultValue={lead?.other_policies ?? ''}
          className="native-input h-auto min-h-24"
        />
      </label>
    </>
  );
}