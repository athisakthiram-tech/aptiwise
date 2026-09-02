'use client';

import { useActionState } from 'react';
import { requestPasswordReset, type AuthState } from '@/app/actions/auth';

export function ForgotPasswordForm() {
  const [state, action, pending] = useActionState<AuthState, FormData>(
    requestPasswordReset,
    {},
  );
  return (
    <form action={action} className="mt-6 space-y-5">
      <label className="block">
        <span className="mb-2 block text-sm font-medium text-slate-700">
          Email address
        </span>
        <input
          autoComplete="email"
          className="native-input"
          maxLength={254}
          name="email"
          placeholder="advisor@example.com"
          required
          type="email"
        />
      </label>
      {state.error ? (
        <p
          className="rounded-xl bg-rose-50 p-3 text-sm text-rose-700"
          role="alert"
        >
          {state.error}
        </p>
      ) : null}
      {state.success ? (
        <output className="block rounded-xl bg-emerald-50 p-3 text-sm text-emerald-700">
          {state.success}
        </output>
      ) : null}
      <button
        className="primary-button flex w-full disabled:cursor-not-allowed disabled:opacity-60"
        disabled={pending}
      >
        {pending ? 'Sending…' : 'Send reset link'}
      </button>
    </form>
  );
}
