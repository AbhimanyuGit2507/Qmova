import { googleErrorStatus } from './google-calendar.client';

/**
 * Whether retrying can help. Permanent failures (bad request, revoked or
 * insufficient permission, integration gone, token that cannot be refreshed)
 * are not retried; they would only burn the retry budget.
 */
export function isPermanentGoogleError(err: any): boolean {
  const message = String(err?.message ?? '');
  if (
    message.includes('could not be refreshed') ||
    message.includes('invalid_grant') ||
    message.includes('Google integration gone')
  ) {
    return true;
  }
  const status = googleErrorStatus(err);
  if (status === 403) {
    const reason = JSON.stringify(err?.response?.data ?? '') + message;
    // Rate limits are transient; everything else on 403 is a permission problem.
    return !/rateLimitExceeded|userRateLimitExceeded|quotaExceeded|Rate Limit/i.test(
      reason,
    );
  }
  return status === 400 || status === 401;
}
