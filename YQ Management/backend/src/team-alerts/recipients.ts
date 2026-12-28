import type { Prisma } from '@prisma/client';
import {
  alertDelivery,
  alertMeta,
  planFeaturesOf,
  type AlertDelivery,
  type AlertKind,
} from '@yq/shared';
import { resolveBranchScope } from '../membership/branch-scope.util';

/** What we need to know about a person to decide what they hear. */
export const PERSON_FIELDS = {
  id: true,
  email: true,
  name: true,
  role: true,
  tenantId: true,
  isDemo: true,
  allowedLocationIds: true,
  allowedPages: true,
  personalSettings: true,
  alertSettings: true,
  memberships: {
    select: {
      tenantId: true,
      role: true,
      scope: true,
      locationIds: true,
      status: true,
    },
  },
} satisfies Prisma.UserSelect;

export type Person = Prisma.UserGetPayload<{ select: typeof PERSON_FIELDS }>;

/** The page a front desk person must be able to open to be told about it. */
const NEEDS_PAGE: Partial<Record<AlertKind, string>> = {
  dailyReport: 'analytics',
  weeklyReport: 'analytics',
  lowRating: 'analytics',
  unanswered: 'inbox',
};

const membershipOf = (p: Person) =>
  p.memberships.find((m) => m.tenantId === p.tenantId) ?? null;

export function mayHear(p: Person, kind: AlertKind): boolean {
  if (p.isDemo || !p.email || membershipOf(p)?.status === 'SUSPENDED')
    return false;
  if (!alertMeta(kind)?.roles.includes(p.role as never)) return false;
  const page = NEEDS_PAGE[kind];
  return !page || p.role !== 'MANAGER' || p.allowedPages.includes(page);
}

export function deliveryFor(p: Person, kind: AlertKind): AlertDelivery {
  if (!mayHear(p, kind)) return 'OFF';
  const before = p.personalSettings as { weeklyReport?: boolean } | null;
  return alertDelivery(
    kind,
    p.role,
    p.alertSettings?.choices,
    before?.weeklyReport,
  );
}

/**
 * The branches a person hears about: those they may see, narrowed to the ones
 * they chose. null: all of them.
 */
export function branchesFor(p: Person): string[] | null {
  const scope = resolveBranchScope({
    role: p.role,
    allowedLocationIds: p.allowedLocationIds,
    membership: membershipOf(p),
  });
  const chosen = p.alertSettings?.locationIds ?? [];
  if (scope.all) return chosen.length ? chosen : null;
  const both = scope.locationIds.filter((id) => chosen.includes(id));
  // A branch taken away from someone must not leave them with every branch.
  return chosen.length && both.length ? both : scope.locationIds;
}

export function hearsBranch(p: Person, locationId?: string | null): boolean {
  const branches = branchesFor(p);
  return !branches || !locationId || branches.includes(locationId);
}

export const featuresOf = (
  tenant: Parameters<typeof planFeaturesOf>[0],
): Record<string, unknown> => planFeaturesOf(tenant);

/** Only businesses with a running plan or trial get emails. */
export const RUNNING_TENANT = {
  subscriptions: { is: { status: { in: ['ACTIVE', 'TRIAL'] } } },
} satisfies Prisma.TenantWhereInput;
