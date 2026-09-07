'use client';
import { useState } from 'react';
import { ageFromDob, todayInIndia } from '@/lib/lead-details';
import type { Lead } from '@/lib/supabase/types';

export function LeadOptionalFields({ lead }: { lead?: Lead }) {
  const [dob, setDob] = useState(lead?.date_of_birth ?? '');
  const age = ageFromDob(dob);
  return (
    <>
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
        <span className="mt-1 block text-sm text-slate-500" aria-live="polite">
          Age: {age === null ? '—' : `${age} years`}
        </span>
      </label>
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
          Annual income (INR, optional)
        </span>
        <input
          type="number"
          name="annual_income"
          min="0"
          max="999999999999.99"
          step="0.01"
          defaultValue={lead?.annual_income ?? ''}
          className="native-input"
        />
      </label>
      {(['address', 'previous_lic_policies', 'other_policies'] as const).map(
        (name) => (
          <label key={name} className="block sm:col-span-2">
            <span className="mb-2 block text-sm font-medium text-slate-700">
              {
                {
                  address: 'Address',
                  previous_lic_policies: 'Previous LIC policies',
                  other_policies: 'Other policies',
                }[name]
              }{' '}
              (optional)
            </span>
            <textarea
              name={name}
              rows={3}
              maxLength={5000}
              defaultValue={lead?.[name] ?? ''}
              className="native-input h-auto min-h-24"
            />
          </label>
        ),
      )}
    </>
  );
}
