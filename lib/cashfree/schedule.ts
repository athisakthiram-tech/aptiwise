const IST_OFFSET_MS = 5.5 * 60 * 60 * 1000;

/**
 * Request the earliest possible first periodic debit: midnight on the next
 * calendar day in India. Cashfree adjusts next_schedule_date when the mandate
 * is authorised later or the chosen payment method requires a longer lead time.
 */
export function getEarliestCashfreeFirstChargeTime(now = new Date()) {
  if (Number.isNaN(now.getTime())) throw new Error('Invalid subscription creation time.');

  const nowInIst = new Date(now.getTime() + IST_OFFSET_MS);
  const nextIstMidnightAsUtc = Date.UTC(
    nowInIst.getUTCFullYear(),
    nowInIst.getUTCMonth(),
    nowInIst.getUTCDate() + 1,
  );

  return new Date(nextIstMidnightAsUtc - IST_OFFSET_MS).toISOString();
}
