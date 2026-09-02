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

export function getTrustedCashfreePlan(value: unknown): TrustedCashfreePlan | null {
  return value === 'monthly' || value === 'yearly' ? PLANS[value] : null;
}

export function getTrustedCashfreePlanById(planId: unknown) {
  return Object.values(PLANS).find((plan) => plan.cashfreePlanId === planId) ?? null;
}

export function addPlanPeriod(start: Date, plan: TrustedCashfreePlan) {
  const end = new Date(start);
  if (plan.intervalType === 'MONTH') end.setUTCMonth(end.getUTCMonth() + 1);
  else end.setUTCFullYear(end.getUTCFullYear() + 1);
  return end;
}
