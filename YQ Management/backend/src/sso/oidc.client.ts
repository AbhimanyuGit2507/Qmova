import { Injectable } from '@nestjs/common';
import { createRemoteJWKSet, jwtVerify } from 'jose';
import { isIP } from 'net';
import { WebhookUrlValidator } from '../webhooks/webhook-url-validator.service';

export interface OidcDiscovery {
  issuer: string;
  authorization_endpoint: string;
  token_endpoint: string;
  jwks_uri: string;
  token_endpoint_auth_methods_supported?: string[];
}

export interface OidcClaims {
  sub: string;
  email?: string;
  email_verified?: boolean | string;
  name?: string;
  [k: string]: unknown;
}

const TIMEOUT_MS = 10_000;
const DISCOVERY_TTL_MS = 60 * 60 * 1000;
const MAX_CACHE_ENTRIES = 500;
const ALGS = ['RS256', 'RS384', 'RS512', 'PS256', 'ES256', 'ES384'];

function isBlockedInternalHost(hostname: string): boolean {
  const host = hostname.replace(/^\[|\]$/g, '').toLowerCase();
  if (
    host === 'localhost' ||
    host.endsWith('.localhost') ||
    host.endsWith('.local') ||
    host.endsWith('.internal')
  ) {
    return true;
  }
  const ipVer = isIP(host);
  if (ipVer === 4) {
    const [a, b] = host.split('.').map(Number);
    return (
      a === 0 ||
      a === 10 ||
      a === 127 ||
      (a === 100 && b >= 64 && b <= 127) ||
      (a === 169 && b === 254) ||
      (a === 172 && b >= 16 && b <= 31) ||
      (a === 192 && b === 168)
    );
  }
  if (ipVer === 6) {
    return (
      host === '::1' ||
      host === '::' ||
      host.startsWith('fc') ||
      host.startsWith('fd') ||
      host.startsWith('fe80') ||
      host.startsWith('::ffff:')
    );
  }
  return false;
}

function assertUrl(raw: string, what: string): URL {
  let u: URL;
  try {
    u = new URL(raw);
  } catch {
    throw new Error(`${what} is not a valid URL`);
  }
  const local = ['localhost', '127.0.0.1', '[::1]'].includes(u.hostname);
  const allowDevLocal = local && process.env.NODE_ENV !== 'production';
  if (u.protocol !== 'https:' && !(u.protocol === 'http:' && allowDevLocal)) {
    throw new Error(`${what} must use https`);
  }
  if (!allowDevLocal && isBlockedInternalHost(u.hostname)) {
    throw new Error(`${what} points to a private or internal host`);
  }
  return u;
}

const addresses = new WebhookUrlValidator();

/** A public name can still lead to an inside address, so look it up first. */
async function assertPublic(raw: string, what: string) {
  const url = assertUrl(raw, what);
  if (url.protocol === 'http:') return; // only on a developer's own computer
  try {
    await addresses.validate(url.toString());
  } catch {
    throw new Error(`${what} could not be reached`);
  }
}

function cacheSet<K, V>(map: Map<K, V>, key: K, val: V) {
  if (map.size >= MAX_CACHE_ENTRIES && !map.has(key)) {
    const oldest = map.keys().next().value;
    if (oldest !== undefined) map.delete(oldest);
  }
  map.set(key, val);
}

@Injectable()
export class OidcClient {
  private readonly discoveryCache = new Map<
    string,
    { at: number; doc: OidcDiscovery }
  >();
  private readonly jwksCache = new Map<
    string,
    ReturnType<typeof createRemoteJWKSet>
  >();

  async discover(issuer: string): Promise<OidcDiscovery> {
    const hit = this.discoveryCache.get(issuer);
    if (hit && Date.now() - hit.at < DISCOVERY_TTL_MS) return hit.doc;
    const base = assertUrl(issuer, 'Issuer').toString().replace(/\/+$/, '');
    await assertPublic(base, 'Issuer');
    const res = await fetch(`${base}/.well-known/openid-configuration`, {
      redirect: 'error',
      signal: AbortSignal.timeout(TIMEOUT_MS),
      headers: { accept: 'application/json' },
    });
    if (!res.ok) throw new Error(`OIDC discovery failed (${res.status})`);
    const doc = (await res.json()) as OidcDiscovery;
    if (String(doc.issuer ?? '').replace(/\/+$/, '') !== base) {
      throw new Error('OIDC discovery issuer mismatch');
    }
    for (const k of [
      'authorization_endpoint',
      'token_endpoint',
      'jwks_uri',
    ] as const) {
      assertUrl(doc[k], k);
    }
    cacheSet(this.discoveryCache, issuer, { at: Date.now(), doc });
    return doc;
  }

  buildAuthorizationUrl(p: {
    discovery: OidcDiscovery;
    clientId: string;
    redirectUri: string;
    state: string;
    nonce: string;
    codeChallenge: string;
    loginHint?: string;
  }): string {
    const u = new URL(p.discovery.authorization_endpoint);
    u.searchParams.set('response_type', 'code');
    u.searchParams.set('client_id', p.clientId);
    u.searchParams.set('redirect_uri', p.redirectUri);
    u.searchParams.set('scope', 'openid email profile');
    u.searchParams.set('state', p.state);
    u.searchParams.set('nonce', p.nonce);
    u.searchParams.set('code_challenge', p.codeChallenge);
    u.searchParams.set('code_challenge_method', 'S256');
    if (p.loginHint) u.searchParams.set('login_hint', p.loginHint);
    return u.toString();
  }

  /** Exchanges the code, verifies the ID token (signature, iss, aud, exp, nonce) and returns its claims. */
  async exchangeAndVerify(p: {
    discovery: OidcDiscovery;
    clientId: string;
    clientSecret?: string | null;
    redirectUri: string;
    code: string;
    codeVerifier: string;
    nonce: string;
  }): Promise<OidcClaims> {
    const body = new URLSearchParams({
      grant_type: 'authorization_code',
      code: p.code,
      redirect_uri: p.redirectUri,
      code_verifier: p.codeVerifier,
    });
    const headers: Record<string, string> = {
      'content-type': 'application/x-www-form-urlencoded',
      accept: 'application/json',
    };
    const methods = p.discovery.token_endpoint_auth_methods_supported;
    if (p.clientSecret) {
      if (
        methods &&
        !methods.includes('client_secret_basic') &&
        methods.includes('client_secret_post')
      ) {
        body.set('client_id', p.clientId);
        body.set('client_secret', p.clientSecret);
      } else {
        headers.authorization =
          'Basic ' +
          Buffer.from(
            `${encodeURIComponent(p.clientId)}:${encodeURIComponent(p.clientSecret)}`,
          ).toString('base64');
      }
    } else {
      body.set('client_id', p.clientId);
    }
    await assertPublic(p.discovery.token_endpoint, 'token_endpoint');
    const res = await fetch(p.discovery.token_endpoint, {
      redirect: 'error',
      method: 'POST',
      headers,
      body,
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    if (!res.ok) throw new Error(`OIDC token exchange failed (${res.status})`);
    const tokens = (await res.json()) as { id_token?: string };
    if (!tokens.id_token) throw new Error('OIDC response had no id_token');

    await assertPublic(p.discovery.jwks_uri, 'jwks_uri');
    let jwks = this.jwksCache.get(p.discovery.jwks_uri);
    if (!jwks) {
      jwks = createRemoteJWKSet(new URL(p.discovery.jwks_uri), {
        timeoutDuration: TIMEOUT_MS,
      });
      cacheSet(this.jwksCache, p.discovery.jwks_uri, jwks);
    }
    const { payload } = await jwtVerify(tokens.id_token, jwks, {
      issuer: p.discovery.issuer,
      audience: p.clientId,
      algorithms: ALGS,
      clockTolerance: 60,
    });
    if (payload.nonce !== p.nonce) throw new Error('OIDC nonce mismatch');
    if (!payload.sub) throw new Error('OIDC id_token has no sub');
    return payload as unknown as OidcClaims;
  }
}
