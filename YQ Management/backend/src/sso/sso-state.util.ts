import { createHash, createHmac, randomBytes, timingSafeEqual } from 'crypto';

/**
 * SSO state: `<id>.<hmac>` where id is random and the HMAC binds it to this
 * server's secret. The token is also the SAML RelayState. The matching record
 * (tenant, nonce, PKCE verifier) lives in Redis, is short-lived and is
 * consumed on first use, so a replayed or forged callback is rejected before
 * any Redis lookup.
 */

export const DEFAULT_STATE_TTL_SECONDS = 600;

export function ssoStateSecret(env: NodeJS.ProcessEnv = process.env): string {
  if (env.SSO_STATE_SECRET && env.SSO_STATE_SECRET.length >= 32) {
    return env.SSO_STATE_SECRET;
  }
  const jwt = env.JWT_SECRET;
  if (!jwt)
    throw new Error('JWT_SECRET (or SSO_STATE_SECRET) is required for SSO');
  return createHmac('sha256', jwt).update('qmova-sso-state-v1').digest('hex');
}

export function ssoStateTtlSeconds(
  env: NodeJS.ProcessEnv = process.env,
): number {
  const n = Number(env.SSO_STATE_TTL_SECONDS);
  return Number.isInteger(n) && n >= 60 && n <= 3600
    ? n
    : DEFAULT_STATE_TTL_SECONDS;
}

const sign = (id: string, secret: string) =>
  createHmac('sha256', secret).update(id).digest('base64url');

export function createStateToken(secret: string): {
  token: string;
  id: string;
} {
  const id = randomBytes(24).toString('base64url');
  return { id, token: `${id}.${sign(id, secret)}` };
}

/** Returns the state id when the signature is valid, otherwise null. */
export function verifyStateToken(
  token: unknown,
  secret: string,
): string | null {
  if (typeof token !== 'string' || token.length > 200) return null;
  const dot = token.indexOf('.');
  if (dot <= 0 || dot === token.length - 1) return null;
  const id = token.slice(0, dot);
  const given = Buffer.from(token.slice(dot + 1));
  const expected = Buffer.from(sign(id, secret));
  if (given.length !== expected.length || !timingSafeEqual(given, expected)) {
    return null;
  }
  return id;
}

export const randomNonce = () => randomBytes(24).toString('base64url');

export function pkcePair(): { verifier: string; challenge: string } {
  const verifier = randomBytes(48).toString('base64url');
  const challenge = createHash('sha256').update(verifier).digest('base64url');
  return { verifier, challenge };
}
