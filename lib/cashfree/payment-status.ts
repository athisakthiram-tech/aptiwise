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
        'Your one-time plan payment is confirmed and paid access is active until the date shown on your dashboard.',
    };
  const state = status?.attempt?.status ?? status?.subscription?.status;
  if (state === 'CANCELLED')
    return {
      title: 'Payment cancelled',
      description:
        'This checkout was cancelled and no paid access was granted.',
    };
  if (state === 'EXPIRED')
    return {
      title: 'Paid access expired',
      description:
        'Your paid access period has ended. Make a new one-time payment to renew.',
    };
  if (state === 'PAST_DUE' || state === 'FAILED')
    return {
      title:
        state === 'PAST_DUE'
          ? 'Payment failed'
          : 'Payment failed',
      description:
        'Cashfree reported an unsuccessful attempt. Paid access has not been confirmed. Check your payment status before trying another checkout.',
    };
  return {
    title: 'Awaiting Cashfree confirmation',
    description:
      'Your payment is pending verification. Paid access starts only after Cashfree confirms a successful payment.',
  };
}
