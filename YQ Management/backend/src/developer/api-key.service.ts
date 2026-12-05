import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { createHash, randomBytes } from 'crypto';
import { PrismaService } from '../prisma/prisma.service';

/** What an API key may be used for. New scopes are added here and nowhere else. */
export const API_KEY_SCOPES = ['visits:read'] as const;
export type ApiKeyScope = (typeof API_KEY_SCOPES)[number];

const KEY_PREFIX = 'qk_live_';
const MAX_KEYS_PER_TENANT = 25;
// lastUsedAt is a convenience for the owner, not an audit trail, so it is only
// rewritten when it is stale; busy integrations do not turn into a write per call.
const LAST_USED_REFRESH_MS = 5 * 60 * 1000;

export interface VerifiedApiKey {
  id: string;
  tenantId: string;
  scopes: string[];
}

const hashKey = (key: string) => createHash('sha256').update(key).digest('hex');

@Injectable()
export class ApiKeyService {
  constructor(private readonly prisma: PrismaService) {}

  async create(
    tenantId: string,
    createdById: string | null,
    input: { name: string; scopes?: string[]; expiresAt?: string | null },
  ) {
    const name = input.name?.trim();
    if (!name) throw new BadRequestException('A key needs a name.');
    if (name.length > 80) throw new BadRequestException('Name is too long.');

    const scopes = input.scopes?.length
      ? [...new Set(input.scopes)]
      : [...API_KEY_SCOPES];
    const unknown = scopes.filter(
      (s) => !(API_KEY_SCOPES as readonly string[]).includes(s),
    );
    if (unknown.length) {
      throw new BadRequestException(`Unknown scope: ${unknown.join(', ')}`);
    }

    let expiresAt: Date | null = null;
    if (input.expiresAt) {
      expiresAt = new Date(input.expiresAt);
      if (Number.isNaN(expiresAt.getTime()) || expiresAt <= new Date()) {
        throw new BadRequestException('Expiry must be a future date.');
      }
    }

    const active = await this.prisma.apiKey.count({
      where: { tenantId, revokedAt: null },
    });
    if (active >= MAX_KEYS_PER_TENANT) {
      throw new BadRequestException(
        `A workspace can have up to ${MAX_KEYS_PER_TENANT} active keys. Revoke one first.`,
      );
    }

    const key = KEY_PREFIX + randomBytes(32).toString('base64url');
    const row = await this.prisma.apiKey.create({
      data: {
        tenantId,
        name,
        prefix: key.slice(0, KEY_PREFIX.length + 4),
        keyHash: hashKey(key),
        scopes,
        createdById,
        expiresAt,
      },
    });
    // The plain key is returned here and never again.
    return { ...this.present(row), key };
  }

  async list(tenantId: string) {
    const rows = await this.prisma.apiKey.findMany({
      where: { tenantId },
      orderBy: { createdAt: 'desc' },
    });
    return rows.map((r) => this.present(r));
  }

  async revoke(tenantId: string, id: string) {
    const row = await this.prisma.apiKey.findFirst({ where: { id, tenantId } });
    if (!row) throw new NotFoundException('API key not found.');
    if (row.revokedAt) return this.present(row);
    const updated = await this.prisma.apiKey.update({
      where: { id },
      data: { revokedAt: new Date() },
    });
    return this.present(updated);
  }

  /** Returns the key's tenant and scopes, or null when the key is unknown, revoked or expired. */
  async verify(rawKey: string): Promise<VerifiedApiKey | null> {
    if (!rawKey.startsWith(KEY_PREFIX)) return null;
    const row = await this.prisma.apiKey.findUnique({
      where: { keyHash: hashKey(rawKey) },
    });
    if (!row || row.revokedAt) return null;
    if (row.expiresAt && row.expiresAt <= new Date()) return null;

    const now = Date.now();
    if (
      !row.lastUsedAt ||
      now - row.lastUsedAt.getTime() > LAST_USED_REFRESH_MS
    ) {
      void this.prisma.apiKey
        .update({ where: { id: row.id }, data: { lastUsedAt: new Date(now) } })
        .catch(() => undefined);
    }
    return { id: row.id, tenantId: row.tenantId, scopes: row.scopes };
  }

  private present(row: {
    id: string;
    name: string;
    prefix: string;
    scopes: string[];
    lastUsedAt: Date | null;
    expiresAt: Date | null;
    revokedAt: Date | null;
    createdAt: Date;
  }) {
    return {
      id: row.id,
      name: row.name,
      prefix: row.prefix,
      scopes: row.scopes,
      lastUsedAt: row.lastUsedAt,
      expiresAt: row.expiresAt,
      revokedAt: row.revokedAt,
      createdAt: row.createdAt,
    };
  }
}
