import { randomInt } from 'crypto';
import { ConflictException } from '@nestjs/common';
import { normalizePortalDomainInput } from '@yq/shared';
import type { PrismaService } from '../prisma/prisma.service';

/** Names in front of the domain that Qmova uses itself. */
export const RESERVED_NAMES = [
  'api',
  'app',
  'www',
  'qmova',
  'admin',
  'superadmin',
  'mail',
  'evo',
  'status',
  'support',
];

/** The reserved names that open a page of ours (frontend/src/middleware.ts). */
export const OWN_SITES = ['www', 'api', 'evo', 'superadmin', 'admin', 'app'];

/** "Joe's Garage" becomes joe-s-garage. */
export function toWebName(raw?: string | null): string {
  return (raw ?? '')
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9-]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

/** Whether a business may use this name for its own web address. */
export async function webNameIsFree(
  prisma: Pick<PrismaService, 'tenant'>,
  name: string,
  ownTenantId?: string,
): Promise<boolean> {
  if (!name || name.length > 63 || RESERVED_NAMES.includes(name)) return false;
  const existing = await prisma.tenant.findFirst({
    where: { subdomain: { equals: name, mode: 'insensitive' } },
    select: { id: true },
  });
  return !existing || existing.id === ownTenantId;
}

/**
 * A free address close to this one. Two shops may both be called Corner
 * Hardware; the second gets corner-hardware-2 without having to think of it.
 */
export async function suggestWebName(
  prisma: Pick<PrismaService, 'tenant'>,
  name: string,
): Promise<string | null> {
  const base = name.slice(0, 58).replace(/-+$/, '');
  if (!base) return null;
  const options = [2, 3, 4, 5, 6, 7, 8, 9].map((n) => `${base}-${n}`);
  options.push(`${base}-${randomInt(1000, 10000)}`);
  const taken = await prisma.tenant.findMany({
    where: { subdomain: { in: options, mode: 'insensitive' } },
    select: { subdomain: true },
  });
  const used = new Set(taken.map((t) => t.subdomain.toLowerCase()));
  return options.find((o) => !used.has(o)) ?? null;
}

/** The name as it is saved, or a refusal the person can act on. */
export async function claimWebName(
  prisma: Pick<PrismaService, 'tenant'>,
  raw: string,
  ownTenantId: string,
): Promise<string> {
  const name = toWebName(raw);
  if (!(await webNameIsFree(prisma, name, ownTenantId))) {
    throw new ConflictException(
      `The web address "${name}" is not available. Please choose another.`,
    );
  }
  return name;
}

/** Domains of ours. No business can connect them or send from them. */
export function isPlatformDomain(domain: string): boolean {
  const own = [
    process.env.DOMAIN_BASE,
    process.env.NEXT_PUBLIC_DOMAIN_BASE,
    process.env.SES_DEFAULT_DOMAIN,
    'qmova.com',
    'qmova.app',
    'yqbuddy.com',
    'localhost',
  ].map((d) => normalizePortalDomainInput(d ?? ''));
  return own.some((d) => d && (domain === d || domain.endsWith(`.${d}`)));
}
