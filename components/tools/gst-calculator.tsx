'use client';

import { useState } from 'react';

const RATES = [0.25, 3, 5, 18, 40];

const inr = (n: number) =>
  '₹' + n.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

export function gstSplit(amount: number, rate: number, mode: 'add' | 'remove') {
  const base = mode === 'add' ? amount : amount / (1 + rate / 100);
  const tax = base * (rate / 100);
  return { base, tax, total: base + tax };
}

export function GstCalculator() {
  const [amount, setAmount] = useState(1000);
  const [rate, setRate] = useState(18);
  const [mode, setMode] = useState<'add' | 'remove'>('add');
  const [supply, setSupply] = useState<'intra' | 'inter'>('intra');
  const { base, tax, total } = gstSplit(amount || 0, rate || 0, mode);

  return (
    <div className="space-y-5">
      <div className="grid grid-cols-2 gap-2 rounded-xl bg-slate-100 p-1 text-sm font-semibold">
        {(['add', 'remove'] as const).map((m) => (
          <button key={m} type="button" onClick={() => setMode(m)}
            className={`h-10 rounded-lg ${mode === m ? 'bg-white text-teal-800 shadow-sm' : 'text-slate-600'}`}>
            {m === 'add' ? 'Add GST (price without GST)' : 'Remove GST (price with GST)'}
          </button>
        ))}
      </div>

      <label className="block text-sm font-medium text-slate-700">
        {mode === 'add' ? 'Amount before GST (₹)' : 'Amount including GST (₹)'}
        <input className="native-input mt-1.5" type="number" inputMode="decimal" min={0} value={amount || ''}
          onChange={(e) => setAmount(Number(e.target.value))} />
      </label>

      <div>
        <p className="text-sm font-medium text-slate-700">GST rate</p>
        <div className="mt-1.5 flex flex-wrap items-center gap-2">
          {RATES.map((r) => (
            <button key={r} type="button" onClick={() => setRate(r)}
              className={`chip-button ${rate === r ? 'border-teal-600 bg-teal-50 text-teal-800' : ''}`}>
              {r}%
            </button>
          ))}
          <label className="flex items-center gap-2 text-sm text-slate-600">
            Other
            <input aria-label="Custom GST rate" className="native-input w-24" type="number" inputMode="decimal" min={0}
              value={rate} onChange={(e) => setRate(Number(e.target.value))} />
          </label>
        </div>
      </div>

      <div>
        <p className="text-sm font-medium text-slate-700">Type of sale</p>
        <div className="mt-1.5 flex flex-wrap gap-2">
          <button type="button" onClick={() => setSupply('intra')}
            className={`chip-button ${supply === 'intra' ? 'border-teal-600 bg-teal-50 text-teal-800' : ''}`}>
            Within the same state (CGST + SGST)
          </button>
          <button type="button" onClick={() => setSupply('inter')}
            className={`chip-button ${supply === 'inter' ? 'border-teal-600 bg-teal-50 text-teal-800' : ''}`}>
            To another state (IGST)
          </button>
        </div>
      </div>

      <div className="overflow-hidden rounded-xl border border-slate-200">
        <dl className="divide-y divide-slate-100 text-sm tabular-nums">
          <div className="flex justify-between px-4 py-3"><dt className="text-slate-600">Price before GST</dt><dd className="font-medium">{inr(base)}</dd></div>
          {supply === 'intra' ? (
            <>
              <div className="flex justify-between px-4 py-3"><dt className="text-slate-600">CGST ({rate / 2}%)</dt><dd>{inr(tax / 2)}</dd></div>
              <div className="flex justify-between px-4 py-3"><dt className="text-slate-600">SGST ({rate / 2}%)</dt><dd>{inr(tax / 2)}</dd></div>
            </>
          ) : (
            <div className="flex justify-between px-4 py-3"><dt className="text-slate-600">IGST ({rate}%)</dt><dd>{inr(tax)}</dd></div>
          )}
          <div className="flex justify-between px-4 py-3"><dt className="text-slate-600">Total GST</dt><dd className="font-medium">{inr(tax)}</dd></div>
          <div className="flex justify-between bg-teal-700 px-4 py-3.5 text-white"><dt>Final price</dt><dd className="text-lg font-bold">{inr(total)}</dd></div>
        </dl>
      </div>
    </div>
  );
}
