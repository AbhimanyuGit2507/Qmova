import { BadRequestException, ForbiddenException } from '@nestjs/common';
import { Role } from '@prisma/client';

/** Roles an invitation may carry. Ownership moves through transfer-ownership;
 *  SUPER_ADMIN is the platform operator and can never come from a workspace. */
export const INVITABLE_ROLES: readonly Role[] = [
  Role.STAFF,
  Role.MANAGER,
  Role.ADMIN,
];

const RANK: Record<Role, number> = {
  STAFF: 1,
  MANAGER: 2,
  ADMIN: 3,
  OWNER: 4,
  SUPER_ADMIN: 5,
};

export function isInvitableRole(role: unknown): role is Role {
  return INVITABLE_ROLES.includes(role as Role);
}

/** The role to store on an invitation, or an error when the caller may not grant it. */
export function resolveInviteRole(
  requested: string | null | undefined,
  actorRole: string | null | undefined,
): Role {
  const role = requested || Role.MANAGER;
  if (!isInvitableRole(role)) {
    throw new BadRequestException('Choose Staff, Manager or Admin.');
  }
  if (RANK[role] > (RANK[actorRole as Role] ?? 0)) {
    throw new ForbiddenException(
      'You cannot invite someone with more access than you have.',
    );
  }
  return role;
}

/** A branch-limited inviter can only hand out branches they hold themselves. */
export function resolveInviteLocations(
  requested: string[] | null | undefined,
  actorLocationIds: string[] | null | undefined,
  actorRole: string | null | undefined,
): string[] {
  const wanted = requested ?? [];
  const own = actorLocationIds ?? [];
  if (actorRole === Role.OWNER || actorRole === Role.SUPER_ADMIN || !own.length)
    return wanted;
  if (!wanted.length) return own;
  if (wanted.some((id) => !own.includes(id))) {
    throw new ForbiddenException(
      'You can only invite people to your own branches.',
    );
  }
  return wanted;
}
