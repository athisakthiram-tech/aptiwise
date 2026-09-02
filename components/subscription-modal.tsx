'use client';

import { Crown, X } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';

type SubscriptionModalProps = {
  open: boolean;
  onClose: () => void;
};

export function SubscriptionModal({ open, onClose }: SubscriptionModalProps) {
  const [upgradeMessageVisible, setUpgradeMessageVisible] = useState(false);
  const dialogRef = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (open && dialog && !dialog.open) dialog.showModal();
  }, [open]);

  if (!open) return null;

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

        <div className="mt-6 grid gap-3 sm:grid-cols-2">
          <button
            className="rounded-2xl border border-slate-200 p-4 text-left transition-colors hover:border-emerald-500 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600"
            onClick={() => setUpgradeMessageVisible(true)}
            type="button"
          >
            <span className="block text-lg font-semibold text-slate-950">
              ₹49 / month
            </span>
            <span className="mt-1 block text-sm text-slate-500">
              Less than ₹2 per day
            </span>
          </button>
          <button
            className="rounded-2xl border-2 border-emerald-600 bg-emerald-50 p-4 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600"
            onClick={() => setUpgradeMessageVisible(true)}
            type="button"
          >
            <span className="block text-lg font-semibold text-slate-950">
              ₹499 / year
            </span>
            <span className="mt-1 block text-sm font-medium text-emerald-700">
              Best value
            </span>
          </button>
        </div>

        {upgradeMessageVisible ? (
          <p
            aria-live="polite"
            className="mt-4 rounded-xl bg-slate-50 px-4 py-3 text-sm text-slate-600"
          >
            Secure online upgrades are coming soon.
          </p>
        ) : null}

        <div className="mt-6 grid gap-3">
          <button
            className="min-h-12 rounded-xl bg-emerald-700 px-4 py-3 font-semibold text-white hover:bg-emerald-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 focus-visible:ring-offset-2"
            onClick={() => setUpgradeMessageVisible(true)}
            type="button"
          >
            Upgrade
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
