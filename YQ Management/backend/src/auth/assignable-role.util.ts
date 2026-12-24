import { ROLE_DEFAULT_ACCESS } from '@yq/shared';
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

/**
 * Pages and patient-record access an inviter may pass on: only their own.
 * With no list given, the new person gets the starting access of their role.
 */
export function resolveInvitePages(
  requested: string[] | null | undefined,
  actor: { role?: string | null; allowedPages?: string[] | null },
  inviteRole?: string | null,
): string[] {
  const starting = ROLE_DEFAULT_ACCESS[inviteRole ?? ''] ?? [];
  if ((RANK[actor.role as Role] ?? 0) >= RANK.ADMIN)
    return requested ?? [...starting];
  const own = actor.allowedPages ?? [];
  if (!requested)
    // My Desk is every staff member's own screen, not something to pass on.
    return starting.filter((page) => page === 'my-desk' || own.includes(page));
  const wanted = requested;
  if (wanted.some((page) => !own.includes(page))) {
    throw new ForbiddenException(
      'You can only give access that you have yourself. Ask an owner or admin.',
    );
  }
  return wanted;
}

/** An invite's code is as good as the access it gives, so only show someone
 *  the codes they could have made themselves. */
export function mayPassOnInvite(
  invite: {
    role: Role;
    allowedLocationIds?: string[] | null;
    allowedPages?: string[] | null;
  },
  actor: {
    role?: string | null;
    allowedLocationIds?: string[] | null;
    allowedPages?: string[] | null;
  },
): boolean {
  const rank = RANK[actor.role as Role] ?? 0;
  if (RANK[invite.role] > rank) return false;
  if (rank >= RANK.ADMIN) return true;
  const own = actor.allowedLocationIds ?? [];
  const branches = invite.allowedLocationIds ?? [];
  const pages = actor.allowedPages ?? [];
  return (
    (!own.length ||
      (branches.length > 0 && branches.every((id) => own.includes(id)))) &&
    (invite.allowedPages ?? []).every((page) => pages.includes(page))
  );
}

/** Nobody may change or remove someone who ranks above them. */
export function assertMayManage(
  actorRole: string | null | undefined,
  targetRole: Role,
) {
  if (RANK[targetRole] > (RANK[actorRole as Role] ?? 0)) {
    throw new ForbiddenException(
      'You cannot change someone who has more access than you.',
    );
  }
}
