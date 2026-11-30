'use client';

import { useMemo, useState } from 'react';

const inr = (n: number) =>
  '₹' + Math.round(n).toLocaleString('en-IN');

export function emi(principal: number, annualRate: number, months: number) {
  if (principal <= 0 || months <= 0) return 0;
  const r = annualRate / 12 / 100;
  if (r === 0) return principal / months;
  const f = Math.pow(1 + r, months);
  return (principal * r * f) / (f - 1);
}

function schedule(principal: number, annualRate: number, months: number, monthly: number) {
  const r = annualRate / 12 / 100;
  const years: { year: number; principal: number; interest: number; balance: number }[] = [];
  let balance = principal;
  for (let m = 1; m <= months; m++) {
    const interest = balance * r;
    const paid = Math.min(monthly - interest, balance);
    balance = Math.max(balance - paid, 0);
    const y = Math.ceil(m / 12);
    if (!years[y - 1]) years[y - 1] = { year: y, principal: 0, interest: 0, balance: 0 };
    years[y - 1].principal += paid;
    years[y - 1].interest += interest;
    years[y - 1].balance = balance;
  }
  return years;
}

const presets = [
  { label: 'Home loan', amount: 3000000, rate: 8.5, years: 20 },
  { label: 'Car loan', amount: 800000, rate: 9.5, years: 5 },
  { label: 'Personal loan', amount: 300000, rate: 13, years: 3 },
];

export function EmiCalculator() {
  const [amount, setAmount] = useState(3000000);
  const [rate, setRate] = useState(8.5);
  const [tenure, setTenure] = useState(20);
  const [unit, setUnit] = useState<'years' | 'months'>('years');

  const months = unit === 'years' ? Math.round(tenure * 12) : Math.round(tenure);
  const monthly = emi(amount, rate, months);
  const total = monthly * months;
  const interest = Math.max(total - amount, 0);
  const rows = useMemo(() => (monthly > 0 ? schedule(amount, rate, months, monthly) : []), [amount, rate, months, monthly]);
  const interestShare = total > 0 ? (interest / total) * 100 : 0;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap gap-2">
        {presets.map((p) => (
          <button
            key={p.label}
            type="button"
            className="chip-button"
            onClick={() => { setAmount(p.amount); setRate(p.rate); setTenure(p.years); setUnit('years'); }}
          >
            {p.label}
          </button>
        ))}
      </div>

      <div className="grid gap-4 sm:grid-cols-3">
        <label className="block text-sm font-medium text-slate-700">
          Loan amount (₹)
          <input className="native-input mt-1.5" type="number" inputMode="numeric" min={0} value={amount || ''}
            onChange={(e) => setAmount(Number(e.target.value))} />
        </label>
        <label className="block text-sm font-medium text-slate-700">
          Interest rate (% per year)
          <input className="native-input mt-1.5" type="number" inputMode="decimal" min={0} step={0.05} value={rate}
            onChange={(e) => setRate(Number(e.target.value))} />
        </label>
        <div className="text-sm font-medium text-slate-700">
          Tenure
          <div className="mt-1.5 flex gap-2">
            <input aria-label="Tenure" className="native-input" type="number" inputMode="numeric" min={0} value={tenure || ''}
              onChange={(e) => setTenure(Number(e.target.value))} />
            <select aria-label="Tenure unit" className="native-input w-28" value={unit}
              onChange={(e) => {
                const next = e.target.value as 'years' | 'months';
                setTenure(next === 'months' ? Math.round(tenure * 12) : Math.round((tenure / 12) * 10) / 10);
                setUnit(next);
              }}>
              <option value="years">Years</option>
              <option value="months">Months</option>
            </select>
          </div>
        </div>
      </div>

      <div className="grid gap-3 sm:grid-cols-3">
        <div className="rounded-xl bg-teal-700 p-4 text-white">
          <p className="text-sm text-teal-100">Monthly EMI</p>
          <p className="mt-1 text-2xl font-bold">{inr(monthly)}</p>
        </div>
        <div className="rounded-xl bg-slate-50 p-4">
          <p className="text-sm text-slate-500">Total interest</p>
          <p className="mt-1 text-xl font-semibold text-slate-900">{inr(interest)}</p>
        </div>
        <div className="rounded-xl bg-slate-50 p-4">
          <p className="text-sm text-slate-500">Total payment</p>
          <p className="mt-1 text-xl font-semibold text-slate-900">{inr(total)}</p>
        </div>
      </div>

      {total > 0 && (
        <div>
          <div className="flex h-3 overflow-hidden rounded-full bg-slate-100" role="img"
            aria-label={`Principal ${Math.round(100 - interestShare)}%, interest ${Math.round(interestShare)}%`}>
            <div className="bg-teal-600" style={{ width: `${100 - interestShare}%` }} />
            <div className="bg-amber-400" style={{ width: `${interestShare}%` }} />
          </div>
          <div className="mt-2 flex gap-4 text-xs text-slate-600">
            <span><span className="mr-1 inline-block size-2 rounded-full bg-teal-600" />Principal {Math.round(100 - interestShare)}%</span>
            <span><span className="mr-1 inline-block size-2 rounded-full bg-amber-400" />Interest {Math.round(interestShare)}%</span>
          </div>
        </div>
      )}

      {rows.length > 0 && (
        <details>
          <summary className="cursor-pointer text-sm font-semibold text-teal-700">Year-by-year repayment schedule</summary>
          <div className="mt-3 overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="bg-slate-50 text-left text-slate-600">
                  <th className="px-3 py-2">Year</th>
                  <th className="px-3 py-2 text-right">Principal paid</th>
                  <th className="px-3 py-2 text-right">Interest paid</th>
                  <th className="px-3 py-2 text-right">Balance left</th>
                </tr>
              </thead>
              <tbody className="tabular-nums">
                {rows.map((r) => (
                  <tr key={r.year} className="border-t border-slate-100">
                    <td className="px-3 py-2">{r.year}</td>
                    <td className="px-3 py-2 text-right">{inr(r.principal)}</td>
                    <td className="px-3 py-2 text-right">{inr(r.interest)}</td>
                    <td className="px-3 py-2 text-right">{inr(r.balance)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </details>
      )}
    </div>
  );
}
