import 'server-only';
import { z } from 'zod';
import { getCashfreeRuntimeConfig } from './config.ts';

const cashfreeSubscriptionSchema = z.object({
  subscription_id: z.string().min(1),
  subscription_session_id: z.string().min(1).optional(),
  subscription_status: z.string().optional(),
  cf_subscription_id: z.union([z.string(), z.number()]).optional(),
  plan_details: z.object({
    plan_id: z.string(),
    plan_currency: z.string().optional(),
    plan_recurring_amount: z.number().optional(),
    plan_interval_type: z.string().nullable().optional(),
    plan_intervals: z.number().nullable().optional(),
  }),
});

export type CashfreeSubscription = z.infer<typeof cashfreeSubscriptionSchema>;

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

export async function createCashfreeSubscription(body: Record<string, unknown>) {
  return cashfreeSubscriptionSchema.parse(
    await cashfreeRequest('/subscriptions', {
      method: 'POST',
      body: JSON.stringify(body),
    }),
  );
}

export async function getCashfreeSubscription(subscriptionId: string) {
  return cashfreeSubscriptionSchema.parse(
    await cashfreeRequest(`/subscriptions/${encodeURIComponent(subscriptionId)}`, {
      method: 'GET',
    }),
  );
}

export function getCashfreeWebhookSigningSecret() {
  const secret = getCashfreeRuntimeConfig().clientSecret;
  return secret;
}
