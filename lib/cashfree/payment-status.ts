export type PaymentStatusPayload = {
  subscription: {
    plan: string;
    status: string;
    current_period_end: string | null;
  } | null;
  attempt: {
    logical_plan: string;
    status: string;
    provider_status: string | null;
  } | null;
};

export function getPaymentStatusMessage(
  status: PaymentStatusPayload | null,
  unavailable: boolean,
) {
  if (unavailable)
    return {
      title: 'Payment status unavailable',
      description:
        'We cannot check your payment status right now. Please try again; do not start another checkout.',
    };
  if (status?.subscription?.status === 'ACTIVE')
    return {
      title: 'Your AptiWise plan is active',
      description:
        'Your account currently has paid access. Any new mandate authorization is separate and does not by itself confirm a new subscription payment.',
    };
  const state = status?.attempt?.status ?? status?.subscription?.status;
  if (state === 'CANCELLED')
    return {
      title: 'Subscription checkout cancelled',
      description:
        'This checkout or subscription was cancelled. The ₹1 authorization does not count as a paid plan payment.',
    };
  if (state === 'EXPIRED')
    return {
      title: 'Subscription expired',
      description:
        'This checkout or subscription has expired. No active paid plan is confirmed.',
    };
  if (state === 'PAST_DUE' || state === 'FAILED')
    return {
      title:
        state === 'PAST_DUE'
          ? 'Subscription payment failed'
          : 'Authorization or payment failed',
      description:
        'Cashfree reported an unsuccessful attempt. Paid access has not been confirmed. Check your payment status before trying another checkout.',
    };
  if (state === 'AUTHORIZED')
    return {
      title: 'Mandate authorized — payment pending',
      description:
        'Your mandate is authorized, but the scheduled subscription payment is pending. The ₹1 authorization is not your ₹49 monthly or ₹499 yearly plan payment. Paid access starts only after a verified successful subscription charge.',
    };
  return {
    title: 'Awaiting Cashfree confirmation',
    description:
      'Authorization and payment are separate steps. Bank approval or the scheduled charge may take longer than this visit. The ₹1 authorization does not unlock paid access. You can return to your dashboard and check again later.',
  };
}
