/**
 * The visit flow is the payment policy. A service's `requiresPayment` flag only
 * decides for visits that have no flow.
 */
export function isPaymentMandatory(
  serviceRequiresPayment: boolean,
  flowTiming?: string | null,
): boolean {
  if (flowTiming) return flowTiming !== 'NONE';
  return serviceRequiresPayment;
}

/** What a new flow charges when nobody chose: pay after the service. */
export const DEFAULT_PAYMENT_TIMING = 'CHECKOUT' as const;

/**
 * When a template's flow should collect payment. Only a PAYMENT stage placed
 * before the work asks for it up front; otherwise the customer pays on the way out.
 */
export function templatePaymentTiming(
  steps: ReadonlyArray<{ type: string }>,
): 'CHECKIN' | 'CHECKOUT' {
  const paymentIdx = steps.findIndex((s) => s.type === 'PAYMENT');
  if (paymentIdx === -1) return 'CHECKOUT';
  const afterWork = steps
    .slice(0, paymentIdx)
    .some((s) => s.type === 'SERVICE' || s.type === 'COLLECTION');
  return afterWork ? 'CHECKOUT' : 'CHECKIN';
}

/**
 * Who may let a customer leave without paying. Staff need the "Take payments"
 * permission; the front desk and above decide for themselves.
 */
export function mayWaivePayment(user: {
  role?: string | null;
  allowedPages?: string[] | null;
}): boolean {
  if (user.role !== 'STAFF') return true;
  return Boolean(user.allowedPages?.includes('payments:record'));
}
