'use client';

import { Check, Crown, LoaderCircle, X } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';

type PlanSelection = 'monthly' | 'yearly';

declare global {
  interface Window {
    Cashfree?: (options: { mode: 'sandbox' | 'production' }) => {
      checkout: (options: {
        paymentSessionId: string;
        redirectTarget: '_self';
      }) => Promise<{ error?: { message?: string } }>;
    };
  }
}

type SubscriptionModalProps = {
  open: boolean;
  onClose: () => void;
};

export function SubscriptionModal({ open, onClose }: SubscriptionModalProps) {
  const [selectedPlan, setSelectedPlan] = useState<PlanSelection>('yearly');
  const [phone, setPhone] = useState('');
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const dialogRef = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (open && dialog && !dialog.open) dialog.showModal();
  }, [open]);

  if (!open) return null;

  async function loadCashfreeSdk() {
    if (window.Cashfree) return;
    await new Promise<void>((resolve, reject) => {
      const existing = document.querySelector<HTMLScriptElement>('script[data-cashfree-sdk]');
      if (existing) {
        existing.addEventListener('load', () => resolve(), { once: true });
        existing.addEventListener('error', () => reject(new Error('SDK load failed')), {
          once: true,
        });
        return;
      }
      const script = document.createElement('script');
      script.src = 'https://sdk.cashfree.com/js/v3/cashfree.js';
      script.async = true;
      script.dataset.cashfreeSdk = 'true';
      script.onload = () => resolve();
      script.onerror = () => reject(new Error('SDK load failed'));
      document.head.appendChild(script);
    });
  }

  async function beginUpgrade() {
    setPending(true);
    setError(null);
    try {
      const response = await fetch('/api/payments/cashfree/orders', {
        method: 'POST',
        credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ plan: selectedPlan, phone }),
      });
      const result: {
        paymentSessionId?: string;
        mode?: 'sandbox' | 'production';
        error?: string;
      } =
        await response.json();
      if (!response.ok || !result.paymentSessionId || !result.mode) {
        throw new Error(result.error || 'Unable to start checkout.');
      }
      await loadCashfreeSdk();
      if (!window.Cashfree) throw new Error('Secure checkout could not be loaded.');
      const checkoutResult = await window
        .Cashfree({ mode: result.mode })
        .checkout({
          paymentSessionId: result.paymentSessionId,
          redirectTarget: '_self',
        });
      if (checkoutResult.error) {
        throw new Error(checkoutResult.error.message || 'Checkout was not completed.');
      }
    } catch (checkoutError) {
      setError(
        checkoutError instanceof Error
          ? checkoutError.message
          : 'Unable to start checkout.',
      );
      setPending(false);
    }
  }

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby="subscription-title"
      aria-modal="true"
      className="fixed inset-0 z-50 m-0 flex h-full max-h-none w-full max-w-none items-end justify-center bg-transparent p-0 sm:items-center sm:p-6"
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
    >
      <button
        aria-label="Close subscription options"
        className="absolute inset-0 cursor-default bg-slate-950/45"
        onClick={onClose}
        type="button"
      />
      <section className="relative w-full rounded-t-3xl bg-white p-6 shadow-2xl sm:max-w-md sm:rounded-3xl sm:p-8">
        <button
          autoFocus
          aria-label="Close subscription options"
          className="absolute right-4 top-4 rounded-full p-2 text-slate-500 hover:bg-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600"
          onClick={onClose}
          type="button"
        >
          <X aria-hidden="true" className="h-5 w-5" />
        </button>

        <div className="mb-5 flex h-11 w-11 items-center justify-center rounded-2xl bg-emerald-100 text-emerald-700">
          <Crown aria-hidden="true" className="h-5 w-5" />
        </div>
        <h2
          className="pr-8 text-2xl font-semibold tracking-tight text-slate-950"
          id="subscription-title"
        >
          You&apos;ve used all 10 free leads
        </h2>
        <p className="mt-2 text-sm leading-6 text-slate-600">
          Continue managing unlimited leads with AptiWise.
        </p>
        <p className="mt-1 text-xs leading-5 text-slate-500">
          Free includes up to 10 stored leads. Paid access does not renew automatically.
        </p>

        <div className="mt-6 grid gap-3 sm:grid-cols-2">
          <button
            aria-pressed={selectedPlan === 'monthly'}
            className={`relative rounded-2xl p-4 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 ${selectedPlan === 'monthly' ? 'border-2 border-emerald-600 bg-emerald-50' : 'border border-slate-200 hover:border-emerald-500'}`}
            onClick={() => setSelectedPlan('monthly')}
            type="button"
          >
            {selectedPlan === 'monthly' ? (
              <Check aria-hidden="true" className="absolute right-3 top-3 size-4 text-emerald-700" />
            ) : null}
            <span className="block text-lg font-semibold text-slate-950">
            ₹49 for 1 month
            </span>
            <span className="mt-1 block text-sm text-slate-500">
              One-time payment
            </span>
          </button>
          <button
            aria-pressed={selectedPlan === 'yearly'}
            className={`relative rounded-2xl p-4 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 ${selectedPlan === 'yearly' ? 'border-2 border-emerald-600 bg-emerald-50' : 'border border-slate-200 hover:border-emerald-500'}`}
            onClick={() => setSelectedPlan('yearly')}
            type="button"
          >
            {selectedPlan === 'yearly' ? (
              <Check aria-hidden="true" className="absolute right-3 top-3 size-4 text-emerald-700" />
            ) : null}
            <span className="block text-lg font-semibold text-slate-950">
              ₹499 for 1 year
            </span>
            <span className="mt-1 block text-sm font-medium text-emerald-700">
              Best value
            </span>
          </button>
        </div>

        <label className="mt-5 block">
          <span className="mb-2 block text-sm font-medium text-slate-700">
            Mobile number for secure checkout
          </span>
          <input
            autoComplete="tel"
            className="native-input"
            inputMode="tel"
            onChange={(event) => setPhone(event.target.value)}
            placeholder="98765 43210"
            type="tel"
            value={phone}
          />
        </label>
        <p className="mt-2 text-xs leading-5 text-slate-500">
          Secure Cashfree checkout. AptiWise never collects your UPI PIN or banking credentials.
        </p>
        <p className="mt-1 text-xs leading-5 text-slate-500">
          Payments do not renew automatically. Pay again when your access period ends.
        </p>

        {error ? (
          <p aria-live="polite" className="mt-4 rounded-xl bg-rose-50 px-4 py-3 text-sm text-rose-700">
            {error}
          </p>
        ) : null}

        <div className="mt-6 grid gap-3">
          <button
            className="min-h-12 rounded-xl bg-emerald-700 px-4 py-3 font-semibold text-white hover:bg-emerald-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 focus-visible:ring-offset-2"
            disabled={pending}
            onClick={beginUpgrade}
            type="button"
          >
            {pending ? (
              <span className="inline-flex items-center gap-2">
                <LoaderCircle aria-hidden="true" className="size-4 animate-spin" />
                Opening secure checkout…
              </span>
            ) : (
              'Upgrade'
            )}
          </button>
          <button
            className="min-h-12 rounded-xl px-4 py-3 font-semibold text-slate-600 hover:bg-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600"
            onClick={onClose}
            type="button"
          >
            Maybe later
          </button>
        </div>
      </section>
    </dialog>
  );
}
