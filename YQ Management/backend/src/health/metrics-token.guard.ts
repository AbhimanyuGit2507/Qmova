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

/**
 * Metrics show how busy the platform is, so they need
 * `Authorization: Bearer $METRICS_TOKEN`. Without a token configured the page
 * does not exist.
 */
@Injectable()
export class MetricsTokenGuard implements CanActivate {
  canActivate(context: ExecutionContext): boolean {
    const expected = process.env.METRICS_TOKEN?.trim();
    if (!expected) throw new NotFoundException();
    const header = context.switchToHttp().getRequest<Request>()
      .headers.authorization;
    const given = /^Bearer\s+(\S+)$/i.exec(header ?? '')?.[1] ?? '';
    if (!timingSafeEqual(digest(given), digest(expected))) {
      throw new UnauthorizedException();
    }
    return true;
  }
}
