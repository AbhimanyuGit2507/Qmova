export const MIN_ONLINE_AMOUNTS_IN_CENTS: Record<string, number> = {
  zar: 800, // R8.00 Stripe minimum
  gbp: 30, // £0.30
  usd: 50, // $0.50
  eur: 50, // €0.50
  cad: 50,
  aud: 50,
  sgd: 50,
  nzd: 50,
  jpy: 50,
};

export interface OnlinePaymentEligibilityInput {
  paymentAccount?: {
    accountStatus?: string | null;
    provider?: string | null;
    chargesEnabled?: boolean | null;
    connectedAccountId?: string | null;
    paystackSubaccountCode?: string | null;
  } | null;
  service: {
    basePrice?: number | null;
    priceCurrency?: string | null;
    paymentMode?: string | null;
    allowOfflinePayment?: boolean | null;
  };
  serviceFlow?: {
    isActive?: boolean | null;
    paymentTiming?: string | null;
    checkinPayMode?: string | null;
  } | null;
  accompanyingGuests?: number | null;
  menuTotalCents?: number | null;
  payAtCounter?: boolean | null;
}

export interface OnlinePaymentEligibilityResult {
  hasActiveGateway: boolean;
  isPaystackActive: boolean;
  minRequiredAmount: number;
  totalBookingPrice: number;
  canChargeOnline: boolean;
  isServiceConfiguredForOnline: boolean;
  isOnlineBooking: boolean;
  allowsCounterFallback: boolean;
}

/**
 * Canonical online payment eligibility & minimum gateway threshold calculation.
 * Shared across TokenController (OTP gate) and VisitIntakeService (visit state)
 * so below-minimum services (e.g. 1–799 ZAR cents on Stripe) can never bypass OTP.
 */
export function computeOnlinePaymentEligibility(
  input: OnlinePaymentEligibilityInput,
): OnlinePaymentEligibilityResult {
  const acc = input.paymentAccount;
  const isOnlinePaymentsEnabled = acc?.accountStatus === 'ENABLED';
  const isStripeReady = Boolean(acc?.chargesEnabled && acc?.connectedAccountId);
  const isPaystackReady = Boolean(acc?.paystackSubaccountCode);
  const hasActiveGateway =
    isOnlinePaymentsEnabled &&
    (acc?.provider === 'paystack'
      ? isPaystackReady
      : acc?.provider === 'stripe'
        ? isStripeReady
        : isPaystackReady || isStripeReady);
  const isPaystackActive = acc?.provider === 'paystack' && isPaystackReady;

  const currency = (input.service.priceCurrency || 'zar').toLowerCase();
  const minRequiredAmount = isPaystackActive
    ? 100
    : MIN_ONLINE_AMOUNTS_IN_CENTS[currency] || 50;

  const guests = Math.max(0, Number(input.accompanyingGuests || 0));
  const menuTotal = Math.max(0, Number(input.menuTotalCents || 0));
  const totalBookingPrice = Math.round(
    (input.service.basePrice ?? 0) * (1 + guests) + menuTotal,
  );
  const canChargeOnline = totalBookingPrice >= minRequiredAmount;

  const flow = input.serviceFlow;
  const payMode = flow?.checkinPayMode ?? 'COUNTER_ONLY';
  const isServiceConfiguredForOnline = flow?.isActive
    ? (flow.paymentTiming === 'BOOKING' || flow.paymentTiming === 'CHECKIN') &&
      totalBookingPrice > 0 &&
      payMode !== 'COUNTER_ONLY'
    : (input.service.paymentMode === 'PREPAY' ||
        input.service.paymentMode === 'OPTIONAL_PREPAY' ||
        input.service.paymentMode === 'PAY_AT_SERVICE') &&
      totalBookingPrice > 0;

  const allowsCounterFallback = flow?.isActive
    ? payMode !== 'STRIPE_ONLY' && input.service.allowOfflinePayment !== false
    : input.service.paymentMode !== 'PREPAY' &&
      input.service.allowOfflinePayment !== false;

  const isOnlineBooking = Boolean(
    !input.payAtCounter &&
    hasActiveGateway &&
    isServiceConfiguredForOnline &&
    canChargeOnline,
  );

  return {
    hasActiveGateway,
    isPaystackActive,
    minRequiredAmount,
    totalBookingPrice,
    canChargeOnline,
    isServiceConfiguredForOnline,
    isOnlineBooking,
    allowsCounterFallback,
  };
}
