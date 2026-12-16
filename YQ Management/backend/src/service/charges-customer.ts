/**
 * Whether a service asks the customer for money. A price that neither the flow
 * nor the service collects is information only, so it is not "required".
 * With no flow (timing unknown) the price alone decides.
 */
export function chargesCustomer(
  price?: number | null,
  flowTiming?: string | null,
  paymentMode?: string | null,
): boolean {
  if (!price || price <= 0) return false;
  if (!flowTiming || flowTiming !== 'NONE') return true;
  return Boolean(paymentMode && paymentMode !== 'NONE');
}
