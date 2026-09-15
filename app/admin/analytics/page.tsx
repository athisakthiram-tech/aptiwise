import 'server-only';
import { notFound } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { isOwner, analyticsExclusions } from '@/lib/admin-access';
import { loadAnalytics } from '@/lib/product-analytics';

export const dynamic = 'force-dynamic';
export const revalidate = 0;
export const fetchCache = 'force-no-store';
export const metadata = { title: 'Owner analytics', robots: { index: false, follow: false } };

export default async function AnalyticsPage() {
  const session = await createClient();
  if (!(await isOwner(session.auth))) notFound();
  let metrics;
  try {
    const excluded = analyticsExclusions(process.env.ANALYTICS_EXCLUDED_USER_IDS);
    metrics = await loadAnalytics(createAdminClient(), excluded);
  } catch {
    return <main className="mx-auto max-w-5xl p-6"><h1 className="text-2xl font-semibold">Owner analytics unavailable</h1><p className="mt-3">Check server analytics configuration and database availability. No partial metrics are shown.</p></main>;
  }
  const cards: [string, number | string][] = [
    ['Registered advisors', metrics.registered], ['Advisors with ≥1 lead', metrics.oneLead],
    ['Advisors with ≥5 leads', metrics.fiveLeads], ['Advisors with ≥10 leads', metrics.tenLeads],
    ['Total stored leads', metrics.totalLeads], ['Leads created today', metrics.leadsToday],
    ['Leads created last 7 days', metrics.leadsSevenDays], ['Recorded CRM-active today', metrics.activeToday],
    ['Recorded CRM-active last 7 days', metrics.activeSevenDays], ['Recorded CRM-active last 30 days', metrics.activeThirtyDays],
    ['Upcoming follow-ups', metrics.upcoming], ['Overdue follow-ups', metrics.overdue],
    ['Current paid advisors', metrics.paid], ['Monthly paid advisors', metrics.monthly],
    ['Yearly paid advisors', metrics.yearly], ['Production payer/adoption ratio', `${metrics.adoptionPercent.toFixed(1)}%`],
  ];
  return <main className="mx-auto max-w-6xl space-y-6 p-4 sm:p-8">
    <header><p className="eyebrow">Owner only</p><h1 className="text-2xl font-semibold">Product analytics</h1><p className="mt-2 text-sm text-slate-600">India Standard Time · trailing calendar windows include today · configured accounts excluded</p></header>
    <section aria-label="Usage metrics" className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
      {cards.map(([label, value]) => <article key={label} className="surface p-5"><h2 className="text-sm text-slate-600">{label}</h2><p className="mt-2 text-2xl font-semibold">{value}</p></article>)}
    </section>
    <section className="surface overflow-x-auto p-5"><h2 className="mb-4 font-semibold">Daily trends · last 30 IST calendar days</h2>
      <table className="w-full text-left text-sm"><thead><tr><th className="p-2">Date (IST)</th><th className="p-2">Registrations</th><th className="p-2">Leads created</th></tr></thead>
        <tbody>{metrics.trends.map((row) => <tr key={row.day} className="border-t border-slate-100"><td className="p-2">{row.day}</td><td className="p-2">{row.registrations}</td><td className="p-2">{row.leads}</td></tr>)}</tbody></table>
    </section>
    <section className="space-y-2 text-sm text-slate-600" aria-label="Metric definitions">
      <p>Recorded CRM-active means a retained lead created/updated or an activity recorded in the window. It does not measure logins or read-only sessions and is not comprehensive DAU/MAU.</p>
      <p>Counts and trends reflect retained records, including unverified registrations. Deleted records and mutable activity history limit historical accuracy. Reads are not a transactional snapshot.</p>
      <p>Follow-ups count current scheduled dates, not completed conversations. Paid counts require unexpired entitlements linked to applied production payments. Plans are one-time, not recurring subscriptions.</p>
      <p>Production payer adoption: {metrics.payers} distinct retained production payers ÷ {metrics.registered} eligible registered advisors; not cohort conversion. Test accounts are excluded only through explicit owner configuration.</p>
    </section>
  </main>;
}
