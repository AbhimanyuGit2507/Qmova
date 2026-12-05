import { Injectable } from '@nestjs/common';
import {
  SAML,
  ValidateInResponseTo,
  type CacheItem,
  type CacheProvider,
  type Profile,
} from '@node-saml/node-saml';
import { RedisService } from '../redis/redis.service';

export interface SamlConnectionConfig {
  entryPoint: string;
  /** IdP entity id. */
  issuer?: string | null;
  /** IdP signing certificate (PEM or bare base64). */
  cert: string;
  /** SP entity id, also the expected Audience. */
  spEntityId: string;
  acsUrl: string;
}

/** Tracks AuthnRequest ids in Redis so InResponseTo can be checked across instances. */
export class RedisSamlCache implements CacheProvider {
  constructor(
    private readonly redis: RedisService,
    private readonly ttlSeconds = 600,
  ) {}
  private k = (key: string) => `sso:saml:req:${key}`;

  async saveAsync(key: string, value: string): Promise<CacheItem | null> {
    await this.redis.client.set(this.k(key), value, 'EX', this.ttlSeconds);
    return { value, createdAt: Date.now() };
  }
  async getAsync(key: string): Promise<string | null> {
    return this.redis.client.get(this.k(key));
  }
  async removeAsync(key: string | null): Promise<string | null> {
    if (!key) return null;
    const v = await this.redis.client.get(this.k(key));
    await this.redis.client.del(this.k(key));
    return v;
  }
  async consumeAsync(key: string): Promise<string | null> {
    const res = await this.redis.client
      .multi()
      .get(this.k(key))
      .del(this.k(key))
      .exec();
    const v = res?.[0]?.[1];
    return typeof v === 'string' ? v : null;
  }
}

/** Extracts the user's email from a validated SAML profile. */
export function emailFromProfile(profile: Profile): string | null {
  const candidates = [
    profile.email,
    profile.mail,
    profile['urn:oid:0.9.2342.19200300.100.1.3'],
    profile[
      'http://schemas.xmlsoap.org/ws/2005/05/identity/claims/emailaddress'
    ],
    profile.nameID,
  ];
  for (const c of candidates) {
    const v = Array.isArray(c) ? c[0] : c;
    if (typeof v === 'string' && /^[^@\s]+@[^@\s]+$/.test(v.trim()))
      return v.trim();
  }
  return null;
}

export function nameFromProfile(profile: Profile): string | undefined {
  const v =
    profile.displayName ??
    profile['http://schemas.xmlsoap.org/ws/2005/05/identity/claims/name'] ??
    profile.cn;
  return typeof v === 'string' && v.trim() ? v.trim() : undefined;
}

@Injectable()
export class SamlClient {
  private readonly cache: RedisSamlCache;
  constructor(redis: RedisService) {
    this.cache = new RedisSamlCache(redis);
  }

  /** Public for tests: builds the node-saml instance for one connection. */
  create(
    cfg: SamlConnectionConfig,
    cacheProvider: CacheProvider = this.cache,
  ): SAML {
    return new SAML({
      entryPoint: cfg.entryPoint,
      issuer: cfg.spEntityId,
      callbackUrl: cfg.acsUrl,
      audience: cfg.spEntityId,
      idpCert: cfg.cert,
      ...(cfg.issuer ? { idpIssuer: cfg.issuer } : {}),
      // node-saml still requires a valid signature on the response or the
      // assertion; either one is accepted so Entra / Okta defaults both work.
      wantAssertionsSigned: false,
      wantAuthnResponseSigned: false,
      validateInResponseTo: ValidateInResponseTo.always,
      cacheProvider,
      acceptedClockSkewMs: 60_000,
      rejectReplayedAssertions: false,
    });
  }

  authorizeUrl(cfg: SamlConnectionConfig, relayState: string): Promise<string> {
    return this.create(cfg).getAuthorizeUrlAsync(relayState, undefined, {});
  }

  async validate(
    cfg: SamlConnectionConfig,
    samlResponse: string,
  ): Promise<Profile> {
    const { profile } = await this.create(cfg).validatePostResponseAsync({
      SAMLResponse: samlResponse,
    });
    if (!profile) throw new Error('SAML response had no profile');
    return profile;
  }
}
