import { Logger } from '@nestjs/common';
import type { PrismaService } from '../prisma/prisma.service';
import { FULL_ACCESS_ROLES } from './branch-scope.util';

const logger = new Logger('MembershipSync');

export interface UserScopeSnapshot {
  id: string;
  tenantId: string;
  role: string;
  allowedLocationIds?: string[] | null;
  allowedServiceIds?: string[] | null;
}

/**
 * Shape a legacy user record as the membership it implies: owners/admins see
 * all branches, a non-empty allowedLocationIds restricts, empty = unrestricted.
 */
export function membershipFromUser(user: UserScopeSnapshot) {
  const full = FULL_ACCESS_ROLES.includes(user.role);
  const locations = Array.from(new Set(user.allowedLocationIds ?? []));
  const selected = !full && locations.length > 0;
  return {
    role: user.role,
    scope: selected ? ('SELECTED' as const) : ('ALL_BRANCHES' as const),
    locationIds: selected ? locations : [],
    serviceIds: user.allowedServiceIds ?? [],
  };
}

/**
 * Keep the membership in step after a legacy path (Team settings, invitations)
 * wrote User.role / allowed* fields. Never throws and never touches status.
 * `prisma` is structurally typed so callers/tests without the model are safe.
 */
export async function syncMembershipFromUser(
  prisma: { membership?: { upsert?: (args: any) => Promise<unknown> } },
  user: UserScopeSnapshot,
  invitedBy?: string | null,
): Promise<void> {
  if (!prisma?.membership?.upsert || !user?.id || !user?.tenantId) return;
  try {
    const shape = membershipFromUser(user);
    await prisma.membership.upsert({
      where: { userId_tenantId: { userId: user.id, tenantId: user.tenantId } },
      update: shape,
      create: {
        userId: user.id,
        tenantId: user.tenantId,
        ...shape,
        invitedBy: invitedBy ?? null,
      },
    });
  } catch (err) {
    logger.warn(
      `Membership sync failed for user ${user.id}: ${(err as Error).message}`,
    );
  }
}

/**
 * Gives everyone in the business a membership. People who join by invite, or
 * joined before the table existed, have none, and without one an owner can't
 * pause their access.
 */
export async function backfillMemberships(
  prisma: PrismaService,
  tenantId: string,
): Promise<void> {
  const missing = await prisma.user.findMany({
    where: { tenantId, memberships: { none: { tenantId } } },
    select: {
      id: true,
      role: true,
      allowedLocationIds: true,
      allowedServiceIds: true,
    },
  });
  if (missing.length === 0) return;
  await prisma.membership.createMany({
    data: missing.map((u) => {
      const user = { ...u, tenantId };
      return {
        userId: u.id,
        tenantId,
        ...membershipFromUser(user),
        role: u.role,
      };
    }),
    skipDuplicates: true,
  });
}
