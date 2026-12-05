import { Injectable } from '@nestjs/common';
import { RedisService } from '../redis/redis.service';
import {
  createStateToken,
  ssoStateSecret,
  ssoStateTtlSeconds,
  verifyStateToken,
} from './sso-state.util';

export interface SsoStateRecord {
  tenantId: string;
  connectionId: string;
  protocol: 'OIDC' | 'SAML';
  nonce?: string;
  codeVerifier?: string;
  redirectUri?: string;
}

const KEY = (id: string) => `sso:state:${id}`;

@Injectable()
export class SsoStateStore {
  constructor(private readonly redis: RedisService) {}

  /** Stores the record and returns the signed state token. */
  async create(record: SsoStateRecord): Promise<string> {
    const { id, token } = createStateToken(ssoStateSecret());
    await this.redis.client.set(
      KEY(id),
      JSON.stringify(record),
      'EX',
      ssoStateTtlSeconds(),
    );
    return token;
  }

  /** Verifies the signature and consumes the record (single use). */
  async consume(token: unknown): Promise<SsoStateRecord | null> {
    const id = verifyStateToken(token, ssoStateSecret());
    if (!id) return null;
    const res = await this.redis.client
      .multi()
      .get(KEY(id))
      .del(KEY(id))
      .exec();
    const raw = res?.[0]?.[1];
    if (typeof raw !== 'string') return null;
    try {
      return JSON.parse(raw) as SsoStateRecord;
    } catch {
      return null;
    }
  }
}
