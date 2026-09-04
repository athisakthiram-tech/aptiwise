export const CASHFREE_API_VERSION = '2025-01-01' as const;

export type CashfreeEnvironment = 'sandbox' | 'production';
export type CashfreeDatabaseEnvironment = 'SANDBOX' | 'PRODUCTION';

type CashfreeEnvironmentSource = Record<string, string | undefined>;

const ENVIRONMENT_CONFIG = {
  sandbox: {
    baseUrl: 'https://sandbox.cashfree.com/pg',
    databaseEnvironment: 'SANDBOX',
    forbiddenPlanMarker: /(?:^|[_-])(?:live|prod|production)(?:[_-]|$)/i,
  },
  production: {
    baseUrl: 'https://api.cashfree.com/pg',
    databaseEnvironment: 'PRODUCTION',
    forbiddenPlanMarker: /(?:^|[_-])(?:sandbox|test)(?:[_-]|$)/i,
  },
} as const;

function required(value: string | undefined, label: string) {
  const normalized = value?.trim();
  if (!normalized) throw new Error(`${label} is not configured.`);
  return normalized;
}

export function getCashfreeRuntimeConfig(
  source: CashfreeEnvironmentSource = process.env,
) {
  const planConfig = getCashfreePlanConfiguration(source);
  return {
    ...planConfig,
    apiVersion: CASHFREE_API_VERSION,
    clientId: required(source.CASHFREE_CLIENT_ID, 'CASHFREE_CLIENT_ID'),
    clientSecret: required(source.CASHFREE_CLIENT_SECRET, 'CASHFREE_CLIENT_SECRET'),
  };
}

export function getCashfreePlanConfiguration(
  source: CashfreeEnvironmentSource = process.env,
) {
  const environment = source.CASHFREE_ENV;
  if (environment !== 'sandbox' && environment !== 'production') {
    throw new Error('CASHFREE_ENV must be sandbox or production.');
  }
  if (source.CASHFREE_API_VERSION !== CASHFREE_API_VERSION) {
    throw new Error(`CASHFREE_API_VERSION must be ${CASHFREE_API_VERSION}.`);
  }

  const selected = ENVIRONMENT_CONFIG[environment];
  const monthlyPlanId = required(
    source.CASHFREE_MONTHLY_PLAN_ID,
    'CASHFREE_MONTHLY_PLAN_ID',
  );
  const yearlyPlanId = required(
    source.CASHFREE_YEARLY_PLAN_ID,
    'CASHFREE_YEARLY_PLAN_ID',
  );
  if (monthlyPlanId === yearlyPlanId) {
    throw new Error('Cashfree monthly and yearly plan IDs must be different.');
  }
  if (
    selected.forbiddenPlanMarker.test(monthlyPlanId) ||
    selected.forbiddenPlanMarker.test(yearlyPlanId)
  ) {
    throw new Error('Cashfree plan IDs appear to target the wrong environment.');
  }

  return {
    environment: environment as CashfreeEnvironment,
    databaseEnvironment: selected.databaseEnvironment as CashfreeDatabaseEnvironment,
    baseUrl: selected.baseUrl,
    monthlyPlanId,
    yearlyPlanId,
  };
}

export type CashfreeRuntimeConfig = ReturnType<typeof getCashfreeRuntimeConfig>;
