/**
 * Pure retry / dunning schedule for tokenised renewals. No clock, no DB.
 *
 * attempt 1 is the charge on the due date. After each failed attempt the next
 * one is scheduled `retryDelaysDays[attempt - 1]` days later. When
 * `maxAttempts` attempts have failed the subscription is suspended.
 */
export interface DunningConfig {
  maxAttempts: number;
  /** Days to wait after failed attempt N (index N-1). Last value is reused. */
  retryDelaysDays: number[];
}

export const DEFAULT_DUNNING: DunningConfig = {
  maxAttempts: 4,
  retryDelaysDays: [1, 3, 5],
};

export type DunningDecision =
  | { action: 'RETRY'; nextAttemptAt: Date; attempt: number }
  | { action: 'SUSPEND'; attempt: number };

const DAY_MS = 86_400_000;

/** Decide what happens after attempt number `failedAttempt` (1-based) failed. */
export function decideAfterFailure(
  failedAttempt: number,
  now: Date,
  config: DunningConfig = DEFAULT_DUNNING,
): DunningDecision {
  if (!Number.isInteger(failedAttempt) || failedAttempt < 1) {
    throw new RangeError('failedAttempt must be a positive integer');
  }
  if (failedAttempt >= config.maxAttempts) {
    return { action: 'SUSPEND', attempt: failedAttempt };
  }
  const delays = config.retryDelaysDays.length ? config.retryDelaysDays : [1];
  const days = delays[Math.min(failedAttempt - 1, delays.length - 1)];
  return {
    action: 'RETRY',
    attempt: failedAttempt,
    nextAttemptAt: new Date(now.getTime() + days * DAY_MS),
  };
}

export function dunningConfigFromEnv(
  env: NodeJS.ProcessEnv = process.env,
): DunningConfig {
  const max = Number(env.ZA_BILLING_MAX_ATTEMPTS);
  const delays = (env.ZA_BILLING_RETRY_DAYS || '')
    .split(',')
    .map((s) => Number(s.trim()))
    .filter((n) => Number.isFinite(n) && n > 0);
  return {
    maxAttempts:
      Number.isInteger(max) && max >= 1 && max <= 10
        ? max
        : DEFAULT_DUNNING.maxAttempts,
    retryDelaysDays: delays.length ? delays : DEFAULT_DUNNING.retryDelaysDays,
  };
}

/** Days a workspace that pays by hand (no stored card) has to pay. */
export const MANUAL_GRACE_DAYS = 3;

/** Days from the due date to the last scheduled retry. */
export function retryWindowDays(config: DunningConfig): number {
  const delays = config.retryDelaysDays.length ? config.retryDelaysDays : [1];
  let days = 0;
  for (let failed = 1; failed < config.maxAttempts; failed++) {
    days += delays[Math.min(failed - 1, delays.length - 1)];
  }
  return days;
}

/**
 * When an unpaid subscription may be ended. Automatic renewals wait until
 * every retry has had its turn plus a day, so the job that ends subscriptions
 * can never overtake the job that retries the card.
 */
export function graceEndsAt(
  sub: { dueAt: Date; renewsAutomatically: boolean; nextAttemptAt?: Date },
  config: DunningConfig = dunningConfigFromEnv(),
): Date {
  if (!sub.renewsAutomatically) {
    return new Date(sub.dueAt.getTime() + MANUAL_GRACE_DAYS * DAY_MS);
  }
  const scheduleEnd =
    sub.dueAt.getTime() + (retryWindowDays(config) + 1) * DAY_MS;
  const retryEnd = sub.nextAttemptAt ? sub.nextAttemptAt.getTime() + DAY_MS : 0;
  return new Date(Math.max(scheduleEnd, retryEnd));
}
