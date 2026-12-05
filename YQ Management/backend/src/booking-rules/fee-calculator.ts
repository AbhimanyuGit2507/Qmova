/**
 * Pure cancellation / no-show / deposit fee rules. No database, no clock:
 * the caller passes the times, so every edge case is testable.
 *
 * All money is integer minor units (cents). Percent values are whole
 * numbers 0-100.
 */

export type FeeType = 'PERCENT' | 'FIXED';

export interface FeePolicy {
  /** Cancelling at least this many hours before the start is free. */
  freeCancelWindowHours: number;
  lateCancelFeeType: FeeType;
  lateCancelFeeValue: number;
  noShowFeeType: FeeType;
  noShowFeeValue: number;
  depositPercent: number;
}

export type FeeEvent = 'CANCEL' | 'NO_SHOW';

export interface FeeInput {
  event: FeeEvent;
  scheduledStart: Date;
  /** When the booking was cancelled or marked no-show. */
  occurredAt: Date;
  /** Price of the booking in minor units; 0 or null for a free service. */
  price: number | null | undefined;
  currency: string;
  policy: FeePolicy;
}

export interface FeeResult {
  /** True only when a charge should be recorded (amount > 0). */
  applies: boolean;
  kind: 'CANCELLATION_FEE' | 'NO_SHOW_FEE';
  amount: number;
  currency: string;
  /** Plain-language explanation stored on the charge. */
  reason: string;
}

const HOUR_MS = 3_600_000;

export function normalizeCurrency(currency: string): string {
  const code = (currency ?? '').trim().toUpperCase();
  if (!/^[A-Z]{3}$/.test(code)) {
    throw new RangeError(`Invalid currency code: "${currency}"`);
  }
  return code;
}

function assertMinorUnits(value: number, label: string): void {
  if (!Number.isInteger(value) || value < 0) {
    throw new RangeError(`${label} must be a non-negative integer`);
  }
}

/** percent of an integer amount, rounded half up, in integer arithmetic. */
export function percentOf(amount: number, percent: number): number {
  assertMinorUnits(amount, 'amount');
  if (!Number.isInteger(percent) || percent < 0 || percent > 100) {
    throw new RangeError('percent must be a whole number from 0 to 100');
  }
  return Math.floor((amount * percent + 50) / 100);
}

function feeAmount(type: FeeType, value: number, price: number): number {
  assertMinorUnits(value, 'fee value');
  if (type === 'PERCENT') return percentOf(price, value);
  // A fixed fee is never larger than the price of a paid booking.
  return price > 0 ? Math.min(value, price) : value;
}

export function computeCancellationFee(input: FeeInput): FeeResult {
  const price = input.price ?? 0;
  assertMinorUnits(price, 'price');
  const currency = normalizeCurrency(input.currency);
  const { policy } = input;

  if (input.event === 'NO_SHOW') {
    const amount = feeAmount(
      policy.noShowFeeType,
      policy.noShowFeeValue,
      price,
    );
    return {
      applies: amount > 0,
      kind: 'NO_SHOW_FEE',
      amount,
      currency,
      reason:
        amount > 0 ? 'Customer did not show up' : 'No no-show fee applies',
    };
  }

  const hoursBefore =
    (input.scheduledStart.getTime() - input.occurredAt.getTime()) / HOUR_MS;
  const window = Math.max(0, policy.freeCancelWindowHours);

  // Exactly on the boundary is still free; anything shorter is late.
  if (hoursBefore >= window) {
    return {
      applies: false,
      kind: 'CANCELLATION_FEE',
      amount: 0,
      currency,
      reason: 'Cancelled within the free cancellation window',
    };
  }

  const amount = feeAmount(
    policy.lateCancelFeeType,
    policy.lateCancelFeeValue,
    price,
  );
  const notice =
    hoursBefore <= 0
      ? 'after the start time'
      : `${Math.floor(hoursBefore * 10) / 10}h before the start`;
  return {
    applies: amount > 0,
    kind: 'CANCELLATION_FEE',
    amount,
    currency,
    reason:
      amount > 0
        ? `Late cancellation: cancelled ${notice} (free until ${window}h before)`
        : 'No late cancellation fee applies',
  };
}

/** Deposit due up front: depositPercent of the price, rounded half up. */
export function computeDeposit(
  price: number | null | undefined,
  depositPercent: number,
): number {
  return percentOf(price ?? 0, depositPercent);
}
