import 'server-only';
import { z } from 'zod';
import { getCashfreeRuntimeConfig } from './config.ts';

const cashfreeOrderSchema = z.object({
  order_id: z.string().min(1),
  cf_order_id: z.string().min(1),
  payment_session_id: z.string().min(1).optional(),
  order_status: z.string(),
  order_amount: z.number(),
  order_currency: z.string(),
  customer_details: z.looseObject({ customer_id: z.string().min(1) }),
});
const cashfreePaymentSchema = z.object({
  cf_payment_id: z.union([z.string(), z.number()]).transform(String),
  payment_status: z.string(), payment_amount: z.number(), payment_currency: z.string(),
  payment_time: z.string().optional(),
});

export type CashfreeOrder = z.infer<typeof cashfreeOrderSchema>;

async function cashfreeRequest(path: string, init: RequestInit) {
  const { clientId, clientSecret, apiVersion, baseUrl } =
    getCashfreeRuntimeConfig();
  const headers = new Headers(init.headers);
  headers.set('accept', 'application/json');
  headers.set('content-type', 'application/json');
  headers.set('x-api-version', apiVersion);
  headers.set('x-client-id', clientId);
  headers.set('x-client-secret', clientSecret);
  const response = await fetch(`${baseUrl}${path}`, {
    ...init,
    cache: 'no-store',
    headers,
  });
  const body: unknown = await response.json().catch(() => null);
  if (!response.ok) {
    throw new Error(`Cashfree request failed with status ${response.status}.`);
  }
  return body;
}

export async function createCashfreeOrder(body: Record<string, unknown>) {
  return cashfreeOrderSchema.parse(
    await cashfreeRequest('/orders', {
      method: 'POST',
      body: JSON.stringify(body),
    }),
  );
}

export async function getCashfreeOrder(orderId: string) {
  return cashfreeOrderSchema.parse(
    await cashfreeRequest(`/orders/${encodeURIComponent(orderId)}`, {
      method: 'GET',
    }),
  );
}

export async function getCashfreeOrderPayments(orderId: string) {
  return z.array(cashfreePaymentSchema).parse(await cashfreeRequest(
    `/orders/${encodeURIComponent(orderId)}/payments`, { method: 'GET' },
  ));
}

export function getCashfreeWebhookSigningSecret() {
  const secret = getCashfreeRuntimeConfig().clientSecret;
  return secret;
}
