import { z } from 'zod';
import {
  getCashfreePlanConfiguration,
  type CashfreeRuntimeConfig,
} from './config.ts';
import { getTrustedCashfreePlan } from './plans.ts';

const requestSchema = z.object({
  plan: z.enum(['monthly', 'yearly']),
  phone: z
    .string()
    .transform((value) => value.replace(/[\s()-]/g, ''))
    .refine((value) => /^(?:\+91)?[6-9]\d{9}$/.test(value), {
      message: 'Enter a valid Indian mobile number.',
    }),
});

export function validateSubscriptionCheckoutRequest(
  user: {
    id: string;
    email?: string | null;
    user_metadata?: Record<string, unknown>;
  } | null,
  input: unknown,
  config: Pick<CashfreeRuntimeConfig, 'monthlyPlanId' | 'yearlyPlanId'> =
    getCashfreePlanConfiguration(),
) {
  if (!user?.email) return { ok: false as const, status: 401 as const };
  const parsed = requestSchema.safeParse(input);
  const plan = parsed.success
    ? getTrustedCashfreePlan(parsed.data.plan, config)
    : null;
  if (!parsed.success || !plan) return { ok: false as const, status: 400 as const };
  return { ok: true as const, user, plan, phone: parsed.data.phone };
}
