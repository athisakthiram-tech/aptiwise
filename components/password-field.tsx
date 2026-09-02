'use client';

import { Eye, EyeOff } from 'lucide-react';
import { useId, useState } from 'react';

type PasswordFieldProps = {
  name: string;
  label: string;
  autoComplete: 'current-password' | 'new-password';
  placeholder?: string;
};

export function PasswordField({
  name,
  label,
  autoComplete,
  placeholder = 'At least 8 characters',
}: PasswordFieldProps) {
  const id = useId();
  const [visible, setVisible] = useState(false);
  return (
    <div className="block">
      <label
        className="mb-2 block text-sm font-medium text-slate-700"
        htmlFor={id}
      >
        {label}
      </label>
      <span className="relative block">
        <input
          autoComplete={autoComplete}
          className="native-input pr-12"
          id={id}
          maxLength={128}
          minLength={autoComplete === 'new-password' ? 8 : undefined}
          name={name}
          placeholder={placeholder}
          required
          type={visible ? 'text' : 'password'}
        />
        <button
          aria-label={
            visible
              ? `Hide ${label.toLowerCase()}`
              : `Show ${label.toLowerCase()}`
          }
          aria-pressed={visible}
          className="absolute inset-y-0 right-0 flex min-h-11 w-11 touch-manipulation items-center justify-center rounded-r-xl text-slate-500 hover:text-slate-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-teal-600"
          onClick={() => setVisible((current) => !current)}
          type="button"
        >
          {visible ? (
            <EyeOff aria-hidden="true" className="size-4" />
          ) : (
            <Eye aria-hidden="true" className="size-4" />
          )}
        </button>
      </span>
    </div>
  );
}
