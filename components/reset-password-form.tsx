'use client';

import { useActionState } from 'react';
import { updatePassword, type AuthState } from '@/app/actions/auth';
import { PasswordField } from '@/components/password-field';

export function ResetPasswordForm() {
  const [state, action, pending] = useActionState<AuthState, FormData>(
    updatePassword,
    {},
  );
  return (
    <form action={action} className="mt-6 space-y-5">
      <PasswordField
        autoComplete="new-password"
        label="New password"
        name="password"
      />
      <PasswordField
        autoComplete="new-password"
        label="Confirm new password"
        name="confirmPassword"
      />
      {state.error ? (
        <p
          className="rounded-xl bg-rose-50 p-3 text-sm text-rose-700"
          role="alert"
        >
          {state.error}
        </p>
      ) : null}
      <button
        className="primary-button flex w-full disabled:cursor-not-allowed disabled:opacity-60"
        disabled={pending}
      >
        {pending ? 'Updating…' : 'Update password'}
      </button>
    </form>
  );
}
