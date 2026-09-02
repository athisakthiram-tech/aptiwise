import 'server-only';
import { z } from 'zod';

const CASHFREE_SANDBOX_BASE_URL = 'https://sandbox.cashfree.com/pg';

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

function getCashfreeConfig() {
  const environment = process.env.CASHFREE_ENV;
  const clientId = process.env.CASHFREE_CLIENT_ID;
  const clientSecret = process.env.CASHFREE_CLIENT_SECRET;
  const apiVersion = process.env.CASHFREE_API_VERSION;
  if (environment !== 'sandbox') {
    throw new Error('Cashfree integration is restricted to sandbox mode.');
  }
  if (!clientId || !clientSecret || apiVersion !== '2025-01-01') {
    throw new Error('Cashfree sandbox environment is not configured.');
  }
  return { clientId, clientSecret, apiVersion };
}

async function cashfreeRequest(path: string, init: RequestInit) {
  const { clientId, clientSecret, apiVersion } = getCashfreeConfig();
  const headers = new Headers(init.headers);
  headers.set('accept', 'application/json');
  headers.set('content-type', 'application/json');
  headers.set('x-api-version', apiVersion);
  headers.set('x-client-id', clientId);
  headers.set('x-client-secret', clientSecret);
  const response = await fetch(`${CASHFREE_SANDBOX_BASE_URL}${path}`, {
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
  const secret = getCashfreeConfig().clientSecret;
  return secret;
}
