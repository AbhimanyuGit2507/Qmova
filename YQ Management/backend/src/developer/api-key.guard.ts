import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
  SetMetadata,
  UnauthorizedException,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import type { ApiKeyScope } from './api-key-scopes';
import { ApiKeyService } from './api-key.service';

const REQUIRED_SCOPE = 'apiKeyScope';

/** Marks a route as needing this scope on the API key presented. */
export const RequireScope = (scope: ApiKeyScope) =>
  SetMetadata(REQUIRED_SCOPE, scope);

/**
 * Authenticates machine callers. The key comes in `Authorization: Bearer qk_live_…`
 * or `x-api-key`. On success `req.user` carries the key's workspace, so the
 * services behind it scope their queries the same way they do for people.
 */
@Injectable()
export class ApiKeyGuard implements CanActivate {
  constructor(
    private readonly keys: ApiKeyService,
    private readonly reflector: Reflector,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const req = context.switchToHttp().getRequest();
    const bearer = /^Bearer\s+(\S+)$/i.exec(
      typeof req.headers.authorization === 'string'
        ? req.headers.authorization
        : '',
    );
    const headerKey = Array.isArray(req.headers['x-api-key'])
      ? req.headers['x-api-key'][0]
      : req.headers['x-api-key'];
    const raw: string | undefined =
      bearer?.[1] ?? (typeof headerKey === 'string' ? headerKey : undefined);
    if (!raw) throw new UnauthorizedException('Missing API key.');

    const key = await this.keys.verify(raw);
    if (!key) throw new UnauthorizedException('Invalid or expired API key.');

    const needed = this.reflector.getAllAndOverride<ApiKeyScope | undefined>(
      REQUIRED_SCOPE,
      [context.getHandler(), context.getClass()],
    );
    if (needed && !key.scopes.includes(needed)) {
      throw new ForbiddenException(
        `This key does not have the ${needed} scope.`,
      );
    }

    req.user = {
      userId: `api-key:${key.id}`,
      sub: `api-key:${key.id}`,
      email: 'api-key',
      role: 'ADMIN',
      tenantId: key.tenantId,
      apiKeyId: key.id,
    };
    return true;
  }
}
