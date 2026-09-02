'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';

type StatusPayload = {
  subscription: { plan: string; status: string; current_period_end: string | null } | null;
  attempt: { logical_plan: string; status: string; provider_status: string | null } | null;
};

export function PaymentReturnStatus() {
  const [status, setStatus] = useState<StatusPayload | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let cancelled = false;
    let attempts = 0;
    const poll = async () => {
      attempts += 1;
      try {
        const response = await fetch('/api/payments/subscription-status', {
          credentials: 'same-origin',
          cache: 'no-store',
        });
        if (!response.ok) throw new Error('Status unavailable');
        const value = (await response.json()) as StatusPayload;
        if (!cancelled) setStatus(value);
        if (!cancelled && value.subscription?.status !== 'ACTIVE' && attempts < 8) {
          window.setTimeout(poll, 2500);
        }
      } catch {
        if (!cancelled) setFailed(true);
      }
    };
    void poll();
    return () => {
      cancelled = true;
    };
  }, []);

  const active = status?.subscription?.status === 'ACTIVE';
  const cancelled = status?.attempt?.status === 'CANCELLED';
  const unsuccessful = ['FAILED', 'PAST_DUE', 'EXPIRED'].includes(status?.attempt?.status ?? '');
  return (
    <div className="surface mx-auto max-w-lg p-6 text-center sm:p-8">
      <h1 className="text-2xl font-semibold tracking-tight text-slate-950">
        {active
          ? 'Your AptiWise plan is active'
          : cancelled
            ? 'Checkout was cancelled'
            : unsuccessful || failed
              ? 'We could not confirm the subscription'
              : 'Confirming your subscription'}
      </h1>
      <p className="mt-3 text-sm leading-6 text-slate-600" aria-live="polite">
        {active
          ? 'Your verified Cashfree payment has been received.'
          : 'Cashfree confirmation can take a moment. Access changes only after a verified payment webhook.'}
      </p>
      <div className="mt-6 flex flex-col gap-3 sm:flex-row sm:justify-center">
        <Link className="primary-button" href="/dashboard">
          Go to dashboard
        </Link>
        {!active ? (
          <button className="secondary-button" onClick={() => window.location.reload()} type="button">
            Check again
          </button>
        ) : null}
      </div>
    </div>
  );
}
