import {
  createParamDecorator,
  ExecutionContext,
  SetMetadata,
} from '@nestjs/common';
import type { BranchRecordKind } from './branch-records';
import { BranchScope, getBranchScope } from './branch-scope.util';

export const BRANCH_SCOPED_KEY = 'branchScoped';

export interface BranchScopedOptions {
  /** Request locations to check: query/body/params property names. Default: locationId. */
  fields?: string[];
}

/**
 * Marks a route as branch-scoped. {@link BranchScopeGuard} then rejects, with
 * 403, a request that names a branch (query, body or route param) outside the
 * caller's scope. Narrowing of "all branches" reads is done in the service
 * with `scopeWhere` (or `BranchScopeService.scopeWhere`).
 */
export const BranchScoped = (options: BranchScopedOptions = {}) =>
  SetMetadata(BRANCH_SCOPED_KEY, { fields: ['locationId'], ...options });

/** Injects the caller's resolved {@link BranchScope}. */
export const CurrentBranchScope = createParamDecorator(
  (_data: unknown, ctx: ExecutionContext): BranchScope =>
    getBranchScope(ctx.switchToHttp().getRequest().user),
);

export const BRANCH_RECORD_KEY = 'branchRecord';

/**
 * Says what the ids in a route's address are, so {@link BranchAccessInterceptor}
 * can look up their branch: `@BranchRecord('visit')` for `:id`, or
 * `@BranchRecord({ stepId: 'visitStep' })`. Null: the record has no branch.
 */
export const BranchRecord = (
  of: BranchRecordKind | Record<string, BranchRecordKind | null>,
) => SetMetadata(BRANCH_RECORD_KEY, typeof of === 'string' ? { id: of } : of);
