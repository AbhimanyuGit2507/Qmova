/**
 * Startup configuration check.
 *
 * In production the process refuses to start when a setting is missing that
 * would otherwise make the app fail open or fail silently later (an unsigned
 * webhook accepted, a payment provider that cannot be verified, a weak JWT
 * key). A feature's secrets are only required once that feature is switched
 * on, so a deployment that does not use, say, Ozow is not blocked by it.
 *
 * Outside production only warnings are printed.
 */

import { parseKeyRing } from '../crypto/key-provider';

interface EnvRule {
  /** Setting that must be present. */
  key: string;
  /** Why it matters, shown in the error. */
  reason: string;
  /** Only required when this returns true (feature switched on). */
  when?: (env: NodeJS.ProcessEnv) => boolean;
}

const has = (env: NodeJS.ProcessEnv, key: string) =>
  typeof env[key] === 'string' && env[key].trim() !== '';

const RULES: EnvRule[] = [
  { key: 'DATABASE_URL', reason: 'database connection' },
  { key: 'JWT_SECRET', reason: 'signs every login session' },
  { key: 'REDIS_HOST', reason: 'queues, cache, rate limits and live updates' },

  // Payment providers: if the provider is configured, its webhook must be
  // verifiable, otherwise anyone could post a fake "paid" notification.
  {
    key: 'OZOW_PRIVATE_KEY',
    reason: 'verifies Ozow payment notifications (HashCheck)',
    when: (e) => has(e, 'OZOW_SITE_CODE'),
  },
  {
    key: 'PAYSTACK_SECRET_KEY',
    reason: 'verifies Paystack webhooks and transactions',
    when: (e) => has(e, 'PAYSTACK_PUBLIC_KEY') && !has(e, 'PAYSTACK_SECRET'),
  },

  // Official WhatsApp (Meta Cloud API).
  {
    key: 'META_APP_SECRET',
    reason: 'verifies Meta WhatsApp webhooks (X-Hub-Signature-256)',
    when: (e) => has(e, 'META_WEBHOOK_VERIFY_TOKEN'),
  },

  // Object storage for uploads.
  {
    key: 'S3_BUCKET',
    reason: 'bucket for uploaded files (STORAGE_DRIVER=s3)',
    when: (e) => e.STORAGE_DRIVER === 's3',
  },

  // Amazon SES.
  {
    key: 'AWS_SECRET_ACCESS_KEY',
    reason: 'sends email through Amazon SES',
    when: (e) => has(e, 'AWS_ACCESS_KEY_ID'),
  },
];

/** Settings that are not fatal when missing but should be visible. */
const RECOMMENDED: EnvRule[] = [
  {
    key: 'STRIPE_WEBHOOK_SECRET',
    reason:
      'verifies Stripe subscription webhooks; without it every Stripe webhook is rejected',
    when: (e) => has(e, 'STRIPE_SECRET_KEY'),
  },
  {
    key: 'RAZORPAY_WEBHOOK_SECRET',
    reason:
      'verifies Razorpay webhooks; without it every Razorpay webhook is rejected (optional: RAZORPAY_KEY_ID / RAZORPAY_KEY_SECRET enable the India rail)',
    when: (e) => has(e, 'RAZORPAY_KEY_ID'),
  },
  { key: 'APP_URL', reason: 'links in customer emails and WhatsApp messages' },
  { key: 'COOKIE_DOMAIN', reason: 'login cookie shared across subdomains' },
  { key: 'SENTRY_DSN', reason: 'error reporting' },
  {
    key: 'SES_SNS_TOPIC_ARNS',
    reason:
      'limits email bounce notices to your own SNS topics; email news cannot be set up without it',
    when: (e) => has(e, 'AWS_ACCESS_KEY_ID'),
  },
  {
    key: 'ENCRYPTION_KEY',
    reason:
      'encrypts customer details for businesses in strict privacy mode; JWT_SECRET is used without it, which ties that data to the login key',
  },
  {
    key: 'METRICS_TOKEN',
    reason: 'opens /health/metrics to your monitoring; hidden without it',
  },
  {
    key: 'ALERT_EMAIL',
    reason: 'who is told about delays, failed jobs and missing backups',
    when: (e) => !has(e, 'ALERT_WEBHOOK_URL'),
  },
  {
    key: 'META_APP_SECRET',
    reason:
      'without it, Meta WhatsApp webhooks are rejected in production; set it if any business uses the official WhatsApp API',
    when: (e) => !has(e, 'META_WEBHOOK_VERIFY_TOKEN'),
  },
];

export interface EnvCheckResult {
  errors: string[];
  warnings: string[];
}

export function checkEnv(env: NodeJS.ProcessEnv = process.env): EnvCheckResult {
  const errors: string[] = [];
  const warnings: string[] = [];

  for (const rule of RULES) {
    if (rule.when && !rule.when(env)) continue;
    if (!has(env, rule.key)) errors.push(`${rule.key} (${rule.reason})`);
  }

  const jwt = env.JWT_SECRET || '';
  if (jwt && jwt.length < 32) {
    errors.push('JWT_SECRET must be at least 32 characters');
  }

  if (has(env, 'METRICS_TOKEN') && env.METRICS_TOKEN!.trim().length < 24) {
    warnings.push('METRICS_TOKEN is short: use at least 24 characters');
  }
  if (
    has(env, 'DIAGNOSTICS_TOKEN') &&
    env.DIAGNOSTICS_TOKEN!.trim().length < 32
  ) {
    warnings.push(
      'DIAGNOSTICS_TOKEN is ignored: it needs at least 32 characters',
    );
  }
  if (/:\/\/[^:]+:postgres@/.test(env.DATABASE_URL ?? '')) {
    warnings.push('DATABASE_URL uses the default database password');
  }

  // Enterprise SSO (all optional). SSO_STATE_SECRET falls back to a key derived
  // from JWT_SECRET; SSO_STATE_TTL_SECONDS defaults to 600. Callback URLs are
  // built from BACKEND_URL.
  if (has(env, 'SSO_STATE_SECRET') && env.SSO_STATE_SECRET!.length < 32) {
    errors.push('SSO_STATE_SECRET must be at least 32 characters when set');
  }
  if (has(env, 'SSO_STATE_TTL_SECONDS')) {
    const ttl = Number(env.SSO_STATE_TTL_SECONDS);
    if (!Number.isInteger(ttl) || ttl < 60 || ttl > 3600) {
      errors.push('SSO_STATE_TTL_SECONDS must be an integer from 60 to 3600');
    }
  }

  // Field encryption (see docs/security-field-encryption-and-rls.md).
  // Without a key the app stores sensitive fields as plaintext (one warning).
  // REQUIRE_FIELD_ENCRYPTION=true turns "no key" into a boot failure in prod.
  let ringSize = 0;
  try {
    ringSize = parseKeyRing(env).length;
  } catch (e) {
    errors.push(`field encryption key is invalid: ${(e as Error).message}`);
  }
  if (env.REQUIRE_FIELD_ENCRYPTION === 'true' && ringSize === 0) {
    errors.push(
      'FIELD_ENCRYPTION_KEYS or FIELD_ENCRYPTION_KEY (REQUIRE_FIELD_ENCRYPTION=true: encrypts credentials and clinical text at rest)',
    );
  }
  if (ringSize === 0) {
    warnings.push(
      'FIELD_ENCRYPTION_KEYS (without it credentials and clinical text are stored as plaintext)',
    );
  }

  for (const rule of RECOMMENDED) {
    if (rule.when && !rule.when(env)) continue;
    if (!has(env, rule.key)) warnings.push(`${rule.key} (${rule.reason})`);
  }

  return { errors, warnings };
}

/**
 * Throws in production when required settings are missing; otherwise logs.
 * Call before the Nest application is created.
 */
export function validateEnvOrExit(env: NodeJS.ProcessEnv = process.env): void {
  const { errors, warnings } = checkEnv(env);
  const isProd = env.NODE_ENV === 'production';

  for (const w of warnings) {
    console.warn(`[config] Recommended setting missing: ${w}`);
  }
  if (errors.length === 0) return;

  const message =
    'Missing or invalid required settings:\n  - ' + errors.join('\n  - ');
  if (isProd) {
    // Fail the boot loudly instead of running with a fail-open configuration.
    throw new Error(message);
  }
  console.warn(`[config] ${message}\n(Allowed outside production.)`);
}
