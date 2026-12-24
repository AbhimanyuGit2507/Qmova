import {
  Injectable,
  CanActivate,
  ExecutionContext,
  ForbiddenException,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { TEAM_ACTIONS, TEAM_PAGES } from '@yq/shared';
import { REQUIRE_PAGE_PERMISSION_KEY } from './permissions.decorator';

/**
 * The permission editor stores journey access as `journeys`; older records
 * and the API use `service-flow`. Both mean the same page.
 */
const PAGE_ALIASES: Record<string, string> = { 'service-flow': 'journeys' };

@Injectable()
export class PermissionsGuard implements CanActivate {
  constructor(private reflector: Reflector) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const required = this.reflector.getAllAndOverride<string[]>(
      REQUIRE_PAGE_PERMISSION_KEY,
      [context.getHandler(), context.getClass()],
    );

    if (!required?.length) {
      return true; // No specific page permission required
    }

    const request = context.switchToHttp().getRequest();
    const userPayload = request.user;

    if (!userPayload) {
      return false; // Not authenticated
    }

    // Admins and owners bypass page permissions
    if (
      userPayload.role === 'SUPER_ADMIN' ||
      userPayload.role === 'OWNER' ||
      userPayload.role === 'ADMIN'
    ) {
      return true;
    }

    // For roles like MANAGER or MANAGER, enforce granular page/action permissions
    const allowed: string[] = userPayload.allowedPages ?? [];
    if (
      !required.some(
        (id) => allowed.includes(id) || allowed.includes(PAGE_ALIASES[id]),
      )
    ) {
      const label = [...TEAM_ACTIONS, ...TEAM_PAGES].find(
        (item) => item.id === required[0],
      )?.label;
      throw new ForbiddenException(
        label
          ? `Your account can't do this yet. Ask an owner or admin to turn on "${label}" for you under Team & Staff.`
          : "Your account can't open this. Ask an owner or admin for access.",
      );
    }

    return true;
  }
}
