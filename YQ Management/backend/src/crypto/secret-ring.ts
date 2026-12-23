/**
 * Secrets for the two older ciphers (customer PII vault, SMTP settings), in the
 * order to try them. The first one encrypts; the rest only read older values.
 *
 * Both ciphers used to fall back to JWT_SECRET, so data exists that only that
 * secret can read. Before changing JWT_SECRET, list the old value in
 * LEGACY_ENCRYPTION_SECRETS (comma separated) or re-encrypt with
 * src/ops/reencrypt-legacy-secrets.ts. See docs/GO_LIVE_RUNBOOK.md.
 */
export function secretRing(
  dedicated: string | undefined,
  env: NodeJS.ProcessEnv = process.env,
): string[] {
  const candidates = [
    dedicated,
    env.JWT_SECRET,
    ...(env.LEGACY_ENCRYPTION_SECRETS ?? '').split(',').map((s) => s.trim()),
  ];
  return [...new Set(candidates.filter((s): s is string => !!s))];
}
