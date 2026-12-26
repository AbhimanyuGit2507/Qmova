import {
  CanActivate,
  ExecutionContext,
  Injectable,
  NotFoundException,
  UnauthorizedException,
} from '@nestjs/common';
import { createHash, timingSafeEqual } from 'crypto';
import type { Request } from 'express';

const digest = (value: string) => createHash('sha256').update(value).digest();

/** Needs `Authorization: Bearer <expected>`; without one configured the page
 *  does not exist. */
function requireBearer(context: ExecutionContext, expected?: string): true {
  if (!expected) throw new NotFoundException();
  const header = context.switchToHttp().getRequest<Request>()
    .headers.authorization;
  const given = /^Bearer\s+(\S+)$/i.exec(header ?? '')?.[1] ?? '';
  if (!timingSafeEqual(digest(given), digest(expected))) {
    throw new UnauthorizedException();
  }
  return true;
}

/** Metrics show how busy the platform is, so they need METRICS_TOKEN. */
@Injectable()
export class MetricsTokenGuard implements CanActivate {
  canActivate(context: ExecutionContext): boolean {
    return requireBearer(context, process.env.METRICS_TOKEN?.trim());
  }
}

/** Logs say more than metrics, so they have their own token, and a short one is
 *  treated as not set. */
@Injectable()
export class DiagnosticsTokenGuard implements CanActivate {
  canActivate(context: ExecutionContext): boolean {
    const token = process.env.DIAGNOSTICS_TOKEN?.trim() ?? '';
    return requireBearer(context, token.length >= 32 ? token : undefined);
  }
}
