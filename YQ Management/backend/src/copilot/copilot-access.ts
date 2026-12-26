import { COPILOT_SETTINGS_MAP } from '@yq/shared';
import {
  BranchScope,
  BranchScopedUser,
  getBranchScope,
} from '../membership/branch-scope.util';

export interface CopilotCaller {
  role: string;
  scope: BranchScope;
  /** Pages and actions the person was given, as on the normal screens. */
  pages: string[];
}

type Tier = 'STAFF' | 'MANAGER' | 'ADMIN';

const RANK: Record<string, number> = {
  STAFF: 1,
  MANAGER: 2,
  ADMIN: 3,
  OWNER: 4,
  SUPER_ADMIN: 5,
};

/**
 * Who may use each read tool, and whether it can be limited to one branch.
 * A tool that is not listed needs MANAGER and an unrestricted account, so a
 * new tool starts closed rather than open.
 */
const READ_TOOLS: Record<string, { tier: Tier; byBranch: boolean }> = {
  search_settings_kb: { tier: 'STAFF', byBranch: true },
  query_live_queue: { tier: 'STAFF', byBranch: true },
  query_appointments: { tier: 'STAFF', byBranch: true },
  query_queues_and_slas: { tier: 'STAFF', byBranch: true },
  get_location_details: { tier: 'MANAGER', byBranch: true },
  query_team_and_staff: { tier: 'MANAGER', byBranch: true },
  find_booking_times: { tier: 'STAFF', byBranch: true },
  find_customer: { tier: 'STAFF', byBranch: true },
  query_audit_logs: { tier: 'ADMIN', byBranch: false },
};
/** Tools that touch no branch data, so a branch limit does not matter. */
const BRANCHLESS = new Set([
  'search_settings_kb',
  // Checked by the service asked for, and by the caller's own branches.
  'find_booking_times',
  'find_customer',
]);

/** Making bookings takes the same access as on the Schedule page. */
export const BOOKING_TOOLS = new Set([
  'find_booking_times',
  'find_customer',
  'stage_booking',
  'stage_booking_change',
]);
const BOOKING_PAGES = ['appointments', 'service-desk'];

const mayBook = (caller: CopilotCaller) =>
  (RANK[caller.role] ?? 0) >= RANK.ADMIN ||
  BOOKING_PAGES.some((page) => caller.pages.includes(page));

const NO_BOOKINGS =
  "Permission denied: this account can't make bookings. An owner or admin can allow it under Team & Staff.";

export function copilotCaller(
  user: BranchScopedUser & { allowedPages?: string[] },
): CopilotCaller {
  return {
    role: user.role || 'STAFF',
    scope: getBranchScope(user),
    pages: user.allowedPages ?? [],
  };
}

/**
 * Applies the caller's own permissions to a tool call. The assistant answers
 * in the caller's name, so it must never see more than they could open.
 */
export function authorizeCopilotTool(
  caller: CopilotCaller,
  name: string,
  args: Record<string, unknown>,
): { args: Record<string, unknown> } | { error: string } {
  if (BOOKING_TOOLS.has(name) && !mayBook(caller))
    return { error: NO_BOOKINGS };
  const rule = READ_TOOLS[name] ?? { tier: 'MANAGER', byBranch: false };
  if ((RANK[caller.role] ?? 0) < RANK[rule.tier]) {
    return {
      error: `Permission denied: this needs ${rule.tier === 'ADMIN' ? 'an admin or owner' : 'a manager, admin or owner'}.`,
    };
  }
  if (caller.scope.all || BRANCHLESS.has(name)) return { args };
  if (!rule.byBranch) {
    return {
      error:
        'Permission denied: this covers every branch, and your account is limited to some of them.',
    };
  }
  const allowed = caller.scope.locationIds;
  const asked = args.locationId;
  if (typeof asked === 'string' && asked) {
    return allowed.includes(asked)
      ? { args }
      : { error: 'Permission denied: you do not have access to this branch.' };
  }
  if (allowed.length === 1) {
    return { args: { ...args, locationId: allowed[0] } };
  }
  return {
    error: allowed.length
      ? `Ask for one branch at a time. Allowed branch ids: ${allowed.join(', ')}`
      : 'Permission denied: no branch is assigned to this account.',
  };
}

/** The page or action a manager needs for each change, as on that page. */
const WRITE_TOOLS: Record<string, string[]> = {
  stage_service_update: ['settings-operations'],
  stage_catalog_batch_mutation: ['settings-operations'],
  stage_bulk_pricing_adjustment: ['settings-operations'],
  stage_location_update: ['settings-operations'],
  stage_resource_update: ['settings-operations'],
  stage_journey_flow_mutation: ['service-flow', 'journeys'],
  stage_whatsapp_template_update: ['settings-integrations'],
};

export interface CopilotWriteTarget {
  /** Settings keys that would change. */
  settings?: string[];
  /** Branches that would change; null stands for the whole business. */
  branches: Array<string | null>;
  removes?: boolean;
}

/**
 * Why this person may not make this change, or null when they may. Used when
 * the assistant proposes a change and again when somebody approves it, since
 * that can be a different person.
 */
export function whyCopilotWriteRefused(
  caller: CopilotCaller,
  tool: string,
  target: CopilotWriteTarget,
): string | null {
  const rank = RANK[caller.role] ?? 0;
  if (rank >= RANK.ADMIN) return null;

  if (BOOKING_TOOLS.has(tool)) {
    if (!mayBook(caller)) return NO_BOOKINGS;
  } else if (rank < RANK.MANAGER) {
    return 'Permission denied: only managers, admins, and owners can make changes.';
  } else if (tool === 'stage_settings_patch') {
    const closed = (target.settings ?? []).find(
      (key) =>
        !COPILOT_SETTINGS_MAP.get(key)?.requiredRoles.includes(
          caller.role as never,
        ),
    );
    if (closed !== undefined) {
      return `Permission denied: only an admin or owner can change "${COPILOT_SETTINGS_MAP.get(closed)?.title ?? closed}".`;
    }
  } else {
    const pages = WRITE_TOOLS[tool];
    if (!pages || target.removes) {
      return 'Permission denied: this needs an admin or owner.';
    }
    if (!pages.some((page) => caller.pages.includes(page))) {
      return "Permission denied: this account can't change this. An owner or admin can allow it under Team & Staff.";
    }
  }

  if (
    !caller.scope.all &&
    target.branches.some(
      (id) => id === null || !caller.scope.locationIds.includes(id),
    )
  ) {
    return 'Permission denied: this change reaches a branch this account has no access to.';
  }
  return null;
}
