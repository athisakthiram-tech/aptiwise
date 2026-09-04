import { z } from 'zod';

const supportedWebhookVersions = new Set(['2023-08-01', '2025-01-01']);

export function isSupportedCashfreePaymentWebhookVersion(value: string | null) {
  return value !== null && supportedWebhookVersions.has(value);
}

const schema = z.object({
  type: z.enum(['PAYMENT_SUCCESS_WEBHOOK', 'PAYMENT_FAILED_WEBHOOK', 'PAYMENT_USER_DROPPED_WEBHOOK']),
  event_time: z.iso.datetime({ offset: true }),
  data: z.object({
    order: z.object({ order_id: z.string().min(1), order_amount: z.number(), order_currency: z.string() }),
    payment: z.object({ cf_payment_id: z.union([z.string(), z.number()]).transform(String),
      payment_status: z.string(), payment_amount: z.number(), payment_currency: z.string(),
      payment_time: z.iso.datetime({ offset: true }).optional() }),
  }),
});

export function parseCashfreePaymentWebhook(value: unknown) { return schema.parse(value); }
