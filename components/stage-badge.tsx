const styles: Record<string, string> = {
  'New Lead': 'bg-blue-50 text-blue-700', Contacted: 'bg-violet-50 text-violet-700', 'Call Later': 'bg-amber-50 text-amber-700',
  'Quotation Given': 'bg-cyan-50 text-cyan-700', 'Decision Pending': 'bg-orange-50 text-orange-700', Converted: 'bg-emerald-50 text-emerald-700', 'Not Interested': 'bg-slate-100 text-slate-600',
};
export function StageBadge({ stage }: { stage: string }) { return <span className={`inline-flex rounded-full px-2.5 py-1 text-[11px] font-semibold ${styles[stage] ?? styles['New Lead']}`}>{stage}</span>; }
