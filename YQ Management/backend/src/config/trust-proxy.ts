/**
 * Which hops Express may believe when reading X-Forwarded-For.
 *
 * Production publishes only Caddy, which reaches the backend over the private
 * Docker network, so we trust loopback and private ranges only. A public
 * address can then never inject a client IP (and so never pick its own
 * rate-limit bucket). Set TRUST_PROXY to a number of hops or to any other
 * value Express accepts to override.
 */
export function resolveTrustProxy(
  env: NodeJS.ProcessEnv = process.env,
): string | number {
  const raw = env.TRUST_PROXY?.trim();
  if (!raw) return 'loopback, linklocal, uniquelocal';
  if (/^\d+$/.test(raw)) return parseInt(raw, 10);
  return raw;
}
