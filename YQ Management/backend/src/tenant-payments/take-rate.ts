/**
 * Platform take-rate on customer payments taken online through a tenant's own
 * provider. Pure: integer minor units in, integer minor units out.
 *
 * fee = round_half_up(amount * bps / 10000) + fixedMinor
 * fee = min(fee, capMinor)   (when a cap is set)
 * fee = min(fee, amount)     (never take more than the customer paid)
 *
 * The percentage part rounds half up (0.5 minor unit rounds to 1). Rounding is
 * done once, on the percentage part only; the fixed part is already integral.
 * Amounts up to 1e9 minor units are safe in double arithmetic (amount * bps
 * stays under 2^53).
 */
export interface TakeRateConfig {
  /** Basis points, 0 - 10000 (100 bps = 1%). */
  bps: number;
  /** Flat fee in minor units added to the percentage part. */
  fixedMinor: number;
  /** Upper limit on the total fee in minor units; null/undefined = no cap. */
  capMinor?: number | null;
}

export interface TakeRateResult {
  fee: number;
  net: number;
}

export const MAX_TAKE_RATE_BPS = 5000;
const MAX_AMOUNT = 1_000_000_000;

function assertInt(v: number, label: string, min: number, max: number): void {
  if (!Number.isInteger(v) || v < min || v > max) {
    throw new RangeError(`${label} must be an integer from ${min} to ${max}`);
  }
}

export function validateTakeRateConfig(c: TakeRateConfig): void {
  assertInt(c.bps, 'bps', 0, MAX_TAKE_RATE_BPS);
  assertInt(c.fixedMinor, 'fixedMinor', 0, MAX_AMOUNT);
  if (c.capMinor != null) assertInt(c.capMinor, 'capMinor', 0, MAX_AMOUNT);
}

export function computePlatformFee(
  amountMinor: number,
  config: TakeRateConfig,
): TakeRateResult {
  assertInt(amountMinor, 'amount', 0, MAX_AMOUNT);
  validateTakeRateConfig(config);
  const pct = Math.floor((amountMinor * config.bps + 5000) / 10000);
  let fee = pct + config.fixedMinor;
  if (config.capMinor != null) fee = Math.min(fee, config.capMinor);
  fee = Math.min(fee, amountMinor);
  return { fee, net: amountMinor - fee };
}

/**
 * Share of a payment's platform fee that belongs to part of that payment
 * (e.g. one booking charge settled by a larger online payment). Rounds down so
 * the shares of one payment never add up to more than its fee.
 */
export function prorateFee(
  paymentFee: number,
  partAmount: number,
  paymentAmount: number,
): number {
  if (paymentFee <= 0 || partAmount <= 0 || paymentAmount <= 0) return 0;
  if (partAmount >= paymentAmount) return paymentFee;
  return Math.floor((paymentFee * partAmount) / paymentAmount);
}
