export interface PaymentAccountState {
  accountStatus?: string | null;
  provider?: string | null;
  chargesEnabled?: boolean | null;
  connectedAccountId?: string | null;
  paystackSubaccountCode?: string | null;
}

/** Whether a business can be paid online right now. */
export function takesOnlinePayments(acc?: PaymentAccountState | null): boolean {
  if (acc?.accountStatus !== 'ENABLED') return false;
  const stripe = Boolean(acc.chargesEnabled && acc.connectedAccountId);
  const paystack = Boolean(acc.paystackSubaccountCode);
  if (acc.provider === 'paystack') return paystack;
  if (acc.provider === 'stripe') return stripe;
  return paystack || stripe;
}
