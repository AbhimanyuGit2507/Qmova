import { CanActivate, ExecutionContext, Injectable } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import {
  BRANCH_SCOPED_KEY,
  BranchScopedOptions,
} from './branch-scope.decorator';
import { assertLocationAllowed } from './branch-scope.util';

/**
 * Use after the JWT guard: `@UseGuards(AuthGuard('jwt'), BranchScopeGuard)`.
 * Does nothing on routes without {@link BranchScoped}.
 */
@Injectable()
export class BranchScopeGuard implements CanActivate {
  constructor(private readonly reflector: Reflector) {}

  canActivate(context: ExecutionContext): boolean {
    const options = this.reflector.getAllAndOverride<
      Required<BranchScopedOptions> | undefined
    >(BRANCH_SCOPED_KEY, [context.getHandler(), context.getClass()]);
    if (!options) return true;

    const req = context.switchToHttp().getRequest();
    if (!req.user) return false;

    for (const field of options.fields) {
      for (const source of [req.query, req.body, req.params]) {
        const value = source?.[field];
        if (typeof value === 'string') {
          assertLocationAllowed(req.user, value);
        } else if (Array.isArray(value)) {
          value.forEach((v) => {
            if (typeof v === 'string') assertLocationAllowed(req.user, v);
          });
        }
      }
    }
    return true;
  }
}
