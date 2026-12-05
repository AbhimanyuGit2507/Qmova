import { Injectable } from '@nestjs/common';
import {
  BranchScope,
  BranchScopedUser,
  assertLocationAllowed,
  getBranchScope,
  isBranchRestricted,
  isLocationAllowed,
  resolveLocationFilter,
  scopeWhere,
} from './branch-scope.util';

/** Injectable facade over branch-scope.util for services that prefer DI. */
@Injectable()
export class BranchScopeService {
  getScope(user: BranchScopedUser | null | undefined): BranchScope {
    return getBranchScope(user);
  }

  isRestricted(user: BranchScopedUser | null | undefined): boolean {
    return isBranchRestricted(user);
  }

  isAllowed(user: BranchScopedUser | null | undefined, locationId: string) {
    return isLocationAllowed(user, locationId);
  }

  /** Throws 403 for a branch outside the user's scope. */
  assertLocation(
    user: BranchScopedUser | null | undefined,
    locationId?: string | null,
  ): void {
    assertLocationAllowed(user, locationId);
  }

  /** Inject the allowed-branch filter into a Prisma where. */
  scopeWhere<T extends Record<string, any>>(
    user: BranchScopedUser | null | undefined,
    where: T,
    field = 'locationId',
  ): T {
    return scopeWhere(user, where, field);
  }

  resolveLocationFilter(
    user: BranchScopedUser | null | undefined,
    requested?: string | null,
  ) {
    return resolveLocationFilter(user, requested);
  }
}
