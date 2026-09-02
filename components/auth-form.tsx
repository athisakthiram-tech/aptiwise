'use client';

import Link from 'next/link';
import { useActionState, useEffect, useState } from 'react';
import {
  login,
  resendVerification,
  signup,
  type AuthState,
} from '@/app/actions/auth';
import { PasswordField } from '@/components/password-field';

export function AuthForm({
  initialMode = 'login',
  notice,
}: {
  initialMode?: 'login' | 'signup';
  notice?: string;
}) {
  const [mode, setMode] = useState<'login' | 'signup'>(initialMode);
  const [loginState, loginAction, loginPending] = useActionState<
    AuthState,
    FormData
  >(login, {});
  const [signupState, signupAction, signupPending] = useActionState<
    AuthState,
    FormData
  >(signup, {});
  const [resendState, resendAction, resendPending] = useActionState<
    AuthState,
    FormData
  >(resendVerification, {});
  const [resendCooldown, setResendCooldown] = useState(0);
  const state = mode === 'login' ? loginState : signupState;
  const pending = loginPending || signupPending;

  useEffect(() => {
    if (resendCooldown <= 0) return;
    const timer = window.setTimeout(
      () => setResendCooldown((seconds) => Math.max(0, seconds - 1)),
      1000,
    );
    return () => window.clearTimeout(timer);
  }, [resendCooldown]);

  return (
    <>
      <div
        aria-label="Authentication mode"
        className="mt-6 grid grid-cols-2 rounded-xl bg-slate-100 p-1"
        role="tablist"
      >
        <button
          aria-selected={mode === 'login'}
          className={`h-9 rounded-lg text-sm font-semibold ${mode === 'login' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-500'}`}
          onClick={() => setMode('login')}
          role="tab"
          type="button"
        >
          Sign in
        </button>
        <button
          aria-selected={mode === 'signup'}
          className={`h-9 rounded-lg text-sm font-semibold ${mode === 'signup' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-500'}`}
          onClick={() => setMode('signup')}
          role="tab"
          type="button"
        >
          Create account
        </button>
      </div>
      <form
        action={mode === 'login' ? loginAction : signupAction}
        className="mt-6 space-y-5"
      >
        {mode === 'signup' ? (
          <label className="block">
            <span className="mb-2 block text-sm font-medium text-slate-700">
              Full name
            </span>
            <input
              autoComplete="name"
              className="native-input"
              maxLength={100}
              minLength={2}
              name="fullName"
              required
            />
          </label>
        ) : null}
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
        <PasswordField
          autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
          label="Password"
          name="password"
        />
        {mode === 'login' ? (
          <div className="-mt-2 text-right">
            <Link
              className="text-sm font-medium text-teal-700 hover:text-teal-800 hover:underline"
              href="/forgot-password"
            >
              Forgot password?
            </Link>
          </div>
        ) : null}
        {notice ? (
          <output className="block rounded-xl bg-emerald-50 p-3 text-sm text-emerald-700">
            {notice}
          </output>
        ) : null}
        {state.error ? (
          <p
            className="rounded-xl bg-rose-50 p-3 text-sm text-rose-700"
            role="alert"
          >
            {state.error}
          </p>
        ) : null}
        {state.success && !state.signupComplete ? (
          <output className="block rounded-xl bg-emerald-50 p-3 text-sm text-emerald-700">
            {state.success}
          </output>
        ) : null}
        <button
          className="primary-button flex w-full disabled:cursor-not-allowed disabled:opacity-60"
          disabled={pending}
        >
          {pending
            ? 'Please wait…'
            : mode === 'login'
              ? 'Sign in'
              : 'Create account'}
        </button>
      </form>
      {mode === 'signup' && signupState.signupComplete ? (
        <section
          aria-live="polite"
          className="mt-5 space-y-4 rounded-xl border border-teal-100 bg-teal-50 p-4"
        >
          <div>
            <p className="font-semibold text-slate-900">
              Check your email for the verification link.
            </p>
            <p className="mt-2 text-sm leading-6 text-slate-600">
              An account may already exist with this email. Try signing in or
              use Forgot Password.
            </p>
          </div>
          <div className="grid gap-2 sm:grid-cols-2">
            <Link
              className="secondary-button flex w-full"
              href="/login"
            >
              Sign in
            </Link>
            <Link
              className="secondary-button flex w-full"
              href="/forgot-password"
            >
              Forgot Password
            </Link>
          </div>
          <form
            action={resendAction}
            className="space-y-3"
            onSubmit={() => setResendCooldown(60)}
          >
            <input
              name="email"
              type="hidden"
              value={signupState.submittedEmail ?? ''}
            />
            <button
              className="text-sm font-semibold text-teal-700 hover:text-teal-800 hover:underline disabled:cursor-not-allowed disabled:opacity-60"
              disabled={resendPending || resendCooldown > 0}
              type="submit"
            >
              {resendPending
                ? 'Sending verification email…'
                : resendCooldown > 0
                  ? `Resend available in ${resendCooldown}s`
                  : 'Resend verification email'}
            </button>
            {resendState.error ? (
              <p className="text-sm text-rose-700" role="alert">
                {resendState.error}
              </p>
            ) : null}
            {resendState.success ? (
              <output className="block text-sm leading-6 text-slate-600">
                {resendState.success}
              </output>
            ) : null}
          </form>
        </section>
      ) : null}
    </>
  );
}
