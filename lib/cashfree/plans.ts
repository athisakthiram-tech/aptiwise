export type AptiWisePlanSelection = 'monthly' | 'yearly';

export type TrustedCashfreePlan = {
  selection: AptiWisePlanSelection;
  cashfreePlanId: string;
  entitlementPlan: 'MONTHLY' | 'YEARLY';
  amount: number;
  currency: 'INR';
  intervalType: 'MONTH' | 'YEAR';
  intervals: 1;
};

const PLANS: Record<AptiWisePlanSelection, TrustedCashfreePlan> = {
  monthly: {
    selection: 'monthly',
    cashfreePlanId: 'aptiwise_monthly_49',
    entitlementPlan: 'MONTHLY',
    amount: 49,
    currency: 'INR',
    intervalType: 'MONTH',
    intervals: 1,
  },
  yearly: {
    selection: 'yearly',
    cashfreePlanId: 'aptiwise_yearly_499',
    entitlementPlan: 'YEARLY',
    amount: 499,
    currency: 'INR',
    intervalType: 'YEAR',
    intervals: 1,
  },
};

export function getTrustedCashfreePlan(
  value: unknown,
): TrustedCashfreePlan | null {
  return value === 'monthly' || value === 'yearly' ? PLANS[value] : null;
}

export function getTrustedCashfreePlanById(planId: unknown) {
  return (
    Object.values(PLANS).find((plan) => plan.cashfreePlanId === planId) ?? null
  );
}

export function addPlanPeriod(start: Date, plan: TrustedCashfreePlan) {
  // Cashfree India bills on IST calendar dates. Clamp Jan 31 / Feb 29 instead
  // of JavaScript's overflowing month arithmetic; never base this on "now".
  const offset = 330 * 60_000;
  const end = new Date(start.getTime() + offset);
  if (Number.isNaN(end.getTime())) throw new Error('Invalid billing date.');
  const day = end.getUTCDate();
  end.setUTCDate(1);
  if (plan.intervalType === 'MONTH')
    end.setUTCMonth(end.getUTCMonth() + plan.intervals);
  else end.setUTCFullYear(end.getUTCFullYear() + plan.intervals);
  const lastDay = new Date(
    Date.UTC(end.getUTCFullYear(), end.getUTCMonth() + 1, 0),
  ).getUTCDate();
  end.setUTCDate(Math.min(day, lastDay));
  return new Date(end.getTime() - offset);
}
