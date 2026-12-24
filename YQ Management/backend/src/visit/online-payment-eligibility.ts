import { pricedPeople } from './party';
import { takesOnlinePayments, type PaymentAccountState } from '@yq/shared';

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
  paymentAccount?: PaymentAccountState | null;
  service: {
    basePrice?: number | null;
    priceCurrency?: string | null;
    paymentMode?: string | null;
    allowOfflinePayment?: boolean | null;
    asksPartySize?: boolean | null;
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
 * Whether the customer may choose the front desk. `allowOfflinePayment` is
 * something else: what an online-only service does when no gateway works.
 */
export const mayPayAtCounter = (
  service: OnlinePaymentEligibilityInput['service'],
  flow: OnlinePaymentEligibilityInput['serviceFlow'],
): boolean =>
  flow?.isActive
    ? flow.checkinPayMode !== 'STRIPE_ONLY'
    : service.paymentMode !== 'PREPAY';

/**
 * Canonical online payment eligibility & minimum gateway threshold calculation.
 * Shared across TokenController (OTP gate) and VisitIntakeService (visit state)
 * so below-minimum services (e.g. 1–799 ZAR cents on Stripe) can never bypass OTP.
 */
export function computeOnlinePaymentEligibility(
  input: OnlinePaymentEligibilityInput,
): OnlinePaymentEligibilityResult {
  const acc = input.paymentAccount;
  const isPaystackReady = Boolean(acc?.paystackSubaccountCode);
  const hasActiveGateway = takesOnlinePayments(acc);
  const isPaystackActive = acc?.provider === 'paystack' && isPaystackReady;

  const currency = (input.service.priceCurrency || 'zar').toLowerCase();
  const minRequiredAmount = isPaystackActive
    ? 100
    : MIN_ONLINE_AMOUNTS_IN_CENTS[currency] || 50;

  const menuTotal = Math.max(0, Number(input.menuTotalCents || 0));
  const totalBookingPrice = Math.round(
    (input.service.basePrice ?? 0) *
      pricedPeople(input.service, input.accompanyingGuests) +
      menuTotal,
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

  const allowsCounterFallback = mayPayAtCounter(input.service, flow);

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
