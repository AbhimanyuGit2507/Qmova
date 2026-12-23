import {
  BranchScope,
  BranchScopedUser,
  getBranchScope,
} from '../membership/branch-scope.util';

export interface CopilotCaller {
  role: string;
  scope: BranchScope;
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
  query_audit_logs: { tier: 'ADMIN', byBranch: false },
};
/** Tools that touch no branch data, so a branch limit does not matter. */
const BRANCHLESS = new Set(['search_settings_kb']);

export function copilotCaller(user: BranchScopedUser): CopilotCaller {
  return { role: user.role || 'STAFF', scope: getBranchScope(user) };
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
