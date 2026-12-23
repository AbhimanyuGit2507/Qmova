/** What is left to refund on a payment, in minor units. */
export function refundableOf(payment: { amount?: number; refundedAmount?: number | null }): number {
  return Math.max(0, (payment.amount ?? 0) - (payment.refundedAmount ?? 0));
}

/** Reads a typed amount ("12.50" or "12,50") as minor units, or null. */
export function parseRefundAmount(text: string, max: number): number | null {
  const match = /^(\d{1,9})(?:[.,](\d{1,2}))?$/.exec(text.trim());
  if (!match) return null;
  const minor = Number(match[1]) * 100 + Number((match[2] ?? '').padEnd(2, '0'));
  return minor >= 1 && minor <= max ? minor : null;
}
