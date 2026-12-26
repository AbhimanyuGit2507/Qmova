import { BadRequestException, ForbiddenException } from '@nestjs/common';

/**
 * Branch scope resolution. Pure functions only (no DI) so any service can
 * call them with the raw `req.user` payload and unit tests stay trivial.
 */

export type MembershipScopeValue = 'ALL_BRANCHES' | 'SELECTED';
export type MembershipStatusValue = 'ACTIVE' | 'SUSPENDED';

export interface MembershipLike {
  role?: string;
  scope: MembershipScopeValue;
  locationIds?: string[] | null;
  serviceIds?: string[] | null;
  status: MembershipStatusValue;
}

export interface BranchScope {
  /** true = every branch of the tenant, no filtering needed */
  all: boolean;
  /** the only branches the person may touch when `all` is false */
  locationIds: string[];
  serviceIds: string[];
  source: 'role' | 'membership' | 'legacy';
}

/** The shape of `req.user` as far as scope is concerned. */
export interface BranchScopedUser {
  role?: string;
  tenantId?: string;
  allowedLocationIds?: string[];
  allowedServiceIds?: string[];
  branchScope?: BranchScope;
}

/** Roles that always see every branch regardless of what their record says. */
export const FULL_ACCESS_ROLES: readonly string[] = [
  'SUPER_ADMIN',
  'OWNER',
  'ADMIN',
];

const ALL: BranchScope = {
  all: true,
  locationIds: [],
  serviceIds: [],
  source: 'role',
};

/**
 * Work out the effective scope for a person.
 *
 * 1. OWNER / ADMIN / SUPER_ADMIN: all branches.
 * 2. A membership, when present: ALL_BRANCHES, or exactly its SELECTED
 *    branches (an empty SELECTED list fails closed: no branch). A suspended
 *    membership also fails closed.
 * 3. Otherwise the legacy User.allowedLocationIds: non-empty restricts, empty
 *    means unrestricted (the long-standing meaning).
 */
export function resolveBranchScope(input: {
  role?: string | null;
  allowedLocationIds?: string[] | null;
  allowedServiceIds?: string[] | null;
  membership?: MembershipLike | null;
}): BranchScope {
  const role = input.role ?? '';
  if (FULL_ACCESS_ROLES.includes(role)) {
    return {
      ...ALL,
      serviceIds: input.membership?.serviceIds?.slice() ?? [],
    };
  }

  const m = input.membership;
  if (m) {
    if (m.status === 'SUSPENDED') {
      return {
        all: false,
        locationIds: [],
        serviceIds: [],
        source: 'membership',
      };
    }
    const serviceIds = m.serviceIds?.slice() ?? [];
    if (m.scope === 'ALL_BRANCHES') {
      return { all: true, locationIds: [], serviceIds, source: 'membership' };
    }
    return {
      all: false,
      locationIds: dedupe(m.locationIds ?? []),
      serviceIds,
      source: 'membership',
    };
  }

  const legacy = dedupe(input.allowedLocationIds ?? []);
  return {
    all: legacy.length === 0,
    locationIds: legacy,
    serviceIds: input.allowedServiceIds?.slice() ?? [],
    source: 'legacy',
  };
}

/** Scope of an authenticated request user (uses the JWT strategy's result when present). */
export function getBranchScope(
  user: BranchScopedUser | null | undefined,
): BranchScope {
  if (!user)
    return { all: false, locationIds: [], serviceIds: [], source: 'legacy' };
  if (user.branchScope) return user.branchScope;
  return resolveBranchScope({
    role: user.role,
    allowedLocationIds: user.allowedLocationIds,
    allowedServiceIds: user.allowedServiceIds,
  });
}

export function isBranchRestricted(
  user: BranchScopedUser | null | undefined,
): boolean {
  return !getBranchScope(user).all;
}

export function isLocationAllowed(
  user: BranchScopedUser | null | undefined,
  locationId: string,
): boolean {
  const scope = getBranchScope(user);
  return scope.all || scope.locationIds.includes(locationId);
}

/**
 * Throws 403 when `locationId` names a branch outside the person's scope.
 * Empty / 'all' ids pass: callers narrow those with {@link scopeWhere}.
 */
export function assertLocationAllowed(
  user: BranchScopedUser | null | undefined,
  locationId?: string | null,
): void {
  if (!locationId || locationId === 'all') return;
  if (!isLocationAllowed(user, locationId)) {
    throw new ForbiddenException('You do not have access to this branch.');
  }
}

/**
 * The branch to store on something a person adds. Without one it would be
 * shared by every branch, which only someone who works at all of them may do:
 * for the others their only branch is filled in, or they choose.
 */
export function branchToSave<T extends string | null | undefined>(
  user: BranchScopedUser | null | undefined,
  locationId: T,
): T | string {
  const scope = getBranchScope(user);
  if (locationId) assertLocationAllowed(user, locationId);
  if (locationId || scope.all) return locationId;
  if (scope.locationIds.length === 1) return scope.locationIds[0];
  throw new BadRequestException('Choose a location.');
}

/**
 * Something without a branch is shared, so changing it reaches every branch.
 * That is for people who work at all of them.
 */
export function assertMayChange(
  user: BranchScopedUser | null | undefined,
  record: { locationId?: string | null },
): void {
  if (getBranchScope(user).all) return;
  if (!record.locationId)
    throw new ForbiddenException(
      'This is used at every location. Ask an owner or admin to change it.',
    );
  assertLocationAllowed(user, record.locationId);
}

/**
 * Whether someone may hand out, remove or open what reaches these branches.
 * An empty list stands for every branch.
 */
export function coversBranches(
  user: BranchScopedUser | null | undefined,
  locationIds: string[],
): boolean {
  const scope = getBranchScope(user);
  if (scope.all) return true;
  return (
    locationIds.length > 0 &&
    locationIds.every((id) => scope.locationIds.includes(id))
  );
}

/**
 * Inject the allowed-branch filter into a Prisma `where`. Returns a new
 * object. An explicit branch filter already on `where` is intersected with
 * the scope rather than replaced; a branch outside the scope yields a
 * filter that matches nothing.
 */
export function scopeWhere<T extends Record<string, any>>(
  user: BranchScopedUser | null | undefined,
  where: T,
  field = 'locationId',
): T {
  const scope = getBranchScope(user);
  if (scope.all) return where;

  const allowed = scope.locationIds;
  const current = (where as Record<string, any>)[field];

  if (current === undefined || current === null) {
    return { ...where, [field]: { in: allowed } };
  }
  if (typeof current === 'string') {
    return {
      ...where,
      [field]: { in: allowed.includes(current) ? [current] : [] },
    };
  }
  if (typeof current === 'object' && Array.isArray(current.in)) {
    return {
      ...where,
      [field]: {
        ...current,
        in: (current.in as string[]).filter((id) => allowed.includes(id)),
      },
    };
  }
  // Some other filter shape (not, notIn, ...): AND the scope on top of it.
  const and = (where as Record<string, any>).AND;
  return {
    ...where,
    AND: [
      ...(Array.isArray(and) ? and : and ? [and] : []),
      { [field]: { in: allowed } },
    ],
  };
}

/**
 * For APIs that take one optional branch id: validates it against the scope
 * and, for a restricted person who asked for "all", returns the allowed list.
 */
export function resolveLocationFilter(
  user: BranchScopedUser | null | undefined,
  requested?: string | null,
): { locationId?: string; locationIds?: string[] } {
  assertLocationAllowed(user, requested);
  if (requested && requested !== 'all') return { locationId: requested };
  const scope = getBranchScope(user);
  return scope.all ? {} : { locationIds: scope.locationIds };
}

function dedupe(ids: string[]): string[] {
  return Array.from(new Set(ids.filter(Boolean)));
}
