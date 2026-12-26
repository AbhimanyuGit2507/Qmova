import type { PrismaService } from '../prisma/prisma.service';
import {
  resolveBranchScope,
  type BranchScope,
  type MembershipLike,
} from './branch-scope.util';

interface DeskOwner {
  tenantId: string;
  userId: string | null;
  email: string | null;
  locationId: string | null;
}

/**
 * The branches a desk link opens: the branch of the profile, and never more
 * than the account it belongs to. Null when that account is suspended.
 */
export async function deskScope(
  prisma: PrismaService,
  staff: DeskOwner,
): Promise<BranchScope | null> {
  const account =
    staff.userId || staff.email
      ? await prisma.user.findFirst({
          where: {
            tenantId: staff.tenantId,
            OR: [
              ...(staff.userId ? [{ id: staff.userId }] : []),
              ...(staff.email ? [{ email: staff.email }] : []),
            ],
          },
          select: {
            role: true,
            allowedLocationIds: true,
            allowedServiceIds: true,
            memberships: { where: { tenantId: staff.tenantId } },
          },
        })
      : null;
  const membership = (account?.memberships?.[0] ??
    null) as MembershipLike | null;
  if (membership?.status === 'SUSPENDED') return null;
  const scope = resolveBranchScope({
    role: account?.role,
    allowedLocationIds: account?.allowedLocationIds,
    allowedServiceIds: account?.allowedServiceIds,
    membership,
  });
  const home = staff.locationId;
  if (!home || !(scope.all || scope.locationIds.includes(home))) return scope;
  return { ...scope, all: false, locationIds: [home] };
}
