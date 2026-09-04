'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import {
  getPaymentStatusMessage,
  type PaymentStatusPayload,
} from '@/lib/cashfree/payment-status';

export function PaymentReturnStatus() {
  const [status, setStatus] = useState<PaymentStatusPayload | null>(null);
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
        const value = (await response.json()) as PaymentStatusPayload;
        if (!cancelled) setStatus(value);
        if (
          !cancelled &&
          value.subscription?.status !== 'ACTIVE' &&
          attempts < 8
        ) {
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
  const message = getPaymentStatusMessage(status, failed);
  return (
    <div className="surface mx-auto max-w-lg p-6 text-center sm:p-8">
      <h1 className="text-2xl font-semibold tracking-tight text-slate-950">
        {message.title}
      </h1>
      <p className="mt-3 text-sm leading-6 text-slate-600" aria-live="polite">
        {message.description}
      </p>
      <div className="mt-6 flex flex-col gap-3 sm:flex-row sm:justify-center">
        <Link className="primary-button" href="/dashboard">
          Go to dashboard
        </Link>
        {!active || failed ? (
          <button
            className="secondary-button"
            onClick={() => window.location.reload()}
            type="button"
          >
            Check again
          </button>
        ) : null}
      </div>
    </div>
  );
}
