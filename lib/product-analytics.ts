import 'server-only';
import type { SupabaseClient } from '@supabase/supabase-js';

export type AnalyticsData = {
  profiles: { id: string; created_at: string }[];
  leads: { id: string; advisor_id: string; created_at: string; updated_at: string; next_follow_up: string | null }[];
  activities: { id: string; advisor_id: string; created_at: string }[];
  subscriptions: { advisor_id: string; plan: string; status: string; current_period_end: string | null; provider: string; provider_subscription_id: string | null }[];
  payments: { id: string; advisor_id: string; environment: string; payment_status: string; entitlement_applied: boolean; payment_amount: number; payment_currency: string; merchant_order_id: string; period_end: string | null }[];
};

const dayFormatter = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'Asia/Kolkata', year: 'numeric', month: '2-digit', day: '2-digit',
});
const clockFormatter = new Intl.DateTimeFormat('en-GB', {
  timeZone: 'Asia/Kolkata', year: 'numeric', month: '2-digit', day: '2-digit',
  hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23',
});
export function istDay(value: Date): string {
  const p = Object.fromEntries(dayFormatter.formatToParts(value).map(({ type, value }) => [type, value]));
  return `${p.year}-${p.month}-${p.day}`;
}
export function analyticsWindows(now: Date) {
  const midnight = new Date(`${istDay(now)}T00:00:00Z`);
  const p = Object.fromEntries(clockFormatter.formatToParts(midnight).map(({ type, value }) => [type, value]));
  const local = Date.parse(`${p.year}-${p.month}-${p.day}T${p.hour}:${p.minute}:${p.second}Z`);
  const today = midnight.getTime() - (local - midnight.getTime());
  return { today, sevenDays: today - 6 * 86400000, thirtyDays: today - 29 * 86400000 };
}

export function calculateAnalytics(data: AnalyticsData, excluded: Set<string>, now = new Date()) {
  const eligible = new Set(data.profiles.filter((p) => !excluded.has(p.id.toLowerCase())).map((p) => p.id));
  const profiles = data.profiles.filter((p) => eligible.has(p.id));
  const leads = data.leads.filter((l) => eligible.has(l.advisor_id));
  const windows = analyticsWindows(now);
  const inWindow = (value: string, start: number) => Date.parse(value) >= start && Date.parse(value) <= now.getTime();
  const counts = new Map<string, number>();
  for (const lead of leads) counts.set(lead.advisor_id, (counts.get(lead.advisor_id) ?? 0) + 1);
  const active = (start: number) => new Set([
    ...leads.filter((l) => inWindow(l.created_at, start) || inWindow(l.updated_at, start)).map((l) => l.advisor_id),
    ...data.activities.filter((a) => eligible.has(a.advisor_id) && inWindow(a.created_at, start)).map((a) => a.advisor_id),
  ]).size;
  const paidApplications = data.payments.filter((p) => eligible.has(p.advisor_id)
    && p.environment === 'PRODUCTION' && p.payment_status === 'SUCCESS' && p.entitlement_applied
    && p.payment_currency === 'INR' && [49, 499].includes(Number(p.payment_amount)));
  const payers = new Set(paidApplications.map((p) => p.advisor_id));
  const currentPaid = data.subscriptions.filter((s) => eligible.has(s.advisor_id)
    && s.provider === 'CASHFREE' && s.status === 'ACTIVE'
    && s.current_period_end && Date.parse(s.current_period_end) > now.getTime()
    && ['MONTHLY', 'YEARLY'].includes(s.plan)
    && paidApplications.some((p) => p.advisor_id === s.advisor_id
      && p.merchant_order_id === s.provider_subscription_id
      && Number(p.payment_amount) === (s.plan === 'MONTHLY' ? 49 : 499)
      && p.period_end !== null && Date.parse(p.period_end) === Date.parse(s.current_period_end!)));
  const trends = Array.from({ length: 30 }, (_, i) => ({
    day: istDay(new Date(windows.thirtyDays + i * 86400000)), registrations: 0, leads: 0,
  }));
  const byDay = new Map(trends.map((row) => [row.day, row]));
  for (const p of profiles) if (inWindow(p.created_at, windows.thirtyDays)) byDay.get(istDay(new Date(p.created_at)))!.registrations++;
  for (const l of leads) if (inWindow(l.created_at, windows.thirtyDays)) byDay.get(istDay(new Date(l.created_at)))!.leads++;
  return {
    registered: profiles.length,
    oneLead: [...counts.values()].filter((n) => n >= 1).length,
    fiveLeads: [...counts.values()].filter((n) => n >= 5).length,
    tenLeads: [...counts.values()].filter((n) => n >= 10).length,
    totalLeads: leads.length,
    leadsToday: leads.filter((l) => inWindow(l.created_at, windows.today)).length,
    leadsSevenDays: leads.filter((l) => inWindow(l.created_at, windows.sevenDays)).length,
    activeToday: active(windows.today), activeSevenDays: active(windows.sevenDays), activeThirtyDays: active(windows.thirtyDays),
    upcoming: leads.filter((l) => l.next_follow_up && Date.parse(l.next_follow_up) >= now.getTime()).length,
    overdue: leads.filter((l) => l.next_follow_up && Date.parse(l.next_follow_up) < now.getTime()).length,
    paid: currentPaid.length,
    monthly: currentPaid.filter((s) => s.plan === 'MONTHLY').length,
    yearly: currentPaid.filter((s) => s.plan === 'YEARLY').length,
    payers: payers.size,
    adoptionPercent: profiles.length ? payers.size / profiles.length * 100 : 0,
    trends,
  };
}

// Called only from the owner-authorized server page. Never return row data to UI.
export async function loadAnalytics(client: SupabaseClient, excluded: Set<string>, now = new Date()) {
  const windows = analyticsWindows(now);
  async function rows<T>(table: string, columns: string, key: string, recent = false): Promise<T[]> {
    const result: T[] = [];
    for (let offset = 0; offset < 100000; offset += 1000) {
      let query = client.from(table).select(columns).order(key).range(offset, offset + 999);
      if (recent) query = query.gte('created_at', new Date(windows.thirtyDays).toISOString());
      if (table === 'payment_gateway_applications') query = query.eq('environment', 'PRODUCTION').eq('payment_status', 'SUCCESS').eq('entitlement_applied', true);
      const { data, error } = await query;
      if (error || !data) throw new Error('Analytics data unavailable.');
      result.push(...(data as unknown as T[]));
      if (data.length < 1000) return result;
    }
    throw new Error('Analytics scan limit reached; aggregation must be moved to the database.');
  }
  const [profiles, leads, activities, subscriptions, payments] = await Promise.all([
    rows<AnalyticsData['profiles'][number]>('profiles', 'id,created_at', 'id'),
    rows<AnalyticsData['leads'][number]>('leads', 'id,advisor_id,created_at,updated_at,next_follow_up', 'id'),
    rows<AnalyticsData['activities'][number]>('activities', 'id,advisor_id,created_at', 'id', true),
    rows<AnalyticsData['subscriptions'][number]>('subscriptions', 'advisor_id,plan,status,current_period_end,provider,provider_subscription_id', 'advisor_id'),
    rows<AnalyticsData['payments'][number]>('payment_gateway_applications', 'id,advisor_id,environment,payment_status,entitlement_applied,payment_amount,payment_currency,merchant_order_id,period_end', 'id'),
  ]);
  return calculateAnalytics({ profiles, leads, activities, subscriptions, payments }, excluded, now);
}
