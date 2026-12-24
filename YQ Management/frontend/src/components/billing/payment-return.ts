export interface BillingTransaction {
  id: string;
  transactionRef?: string | null;
  status?: string | null;
  /** Minor units. */
  amount?: number | null;
  currency?: string | null;
  createdAt?: string | null;
}

const PAID = ['COMPLETE', 'SUCCESS', 'SUCCEEDED', 'PAID'];

export function isPaidTransaction(tx: Pick<BillingTransaction, 'status'>): boolean {
  return PAID.includes((tx.status ?? '').toUpperCase());
}

/** Where a payment stands, from the server's own records only. */
export function paymentReturnState(
  transactions: BillingTransaction[],
  reference?: string,
): 'paid' | 'failed' | 'checking' {
  const tx = reference
    ? transactions.find((t) => t.transactionRef === reference)
    : undefined;
  if (!tx) return 'checking';
  if (isPaidTransaction(tx)) return 'paid';
  return (tx.status ?? '').toUpperCase() === 'FAILED' ? 'failed' : 'checking';
}
