import {
  CanActivate,
  ExecutionContext,
  HttpException,
  HttpStatus,
  Injectable,
  Logger,
} from '@nestjs/common';
import type { Request, Response } from 'express';
import { RedisService } from '../redis/redis.service';

export const API_CALLS_PER_MINUTE = 120;

/**
 * Limits each API key, across all servers. Runs after ApiKeyGuard. The general
 * limit per address still applies in front of it.
 */
@Injectable()
export class ApiRateLimitGuard implements CanActivate {
  private readonly logger = new Logger(ApiRateLimitGuard.name);

  constructor(private readonly redis: RedisService) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const http = context.switchToHttp();
    const { user } = http.getRequest<
      Request & { user: { apiKeyId: string } }
    >();
    const res = http.getResponse<Response>();
    const now = Date.now();
    const minute = Math.floor(now / 60_000);
    const secondsLeft = 60 - Math.floor((now % 60_000) / 1000);

    let used: number;
    try {
      const key = `api-rate:${user.apiKeyId}:${minute}`;
      used = await this.redis.client.incr(key);
      if (used === 1) await this.redis.client.expire(key, 120);
    } catch (err) {
      // Integrations keep working when the counter is unavailable.
      this.logger.warn(`Rate limit not counted: ${(err as Error).message}`);
      return true;
    }
    res.setHeader('X-RateLimit-Limit', API_CALLS_PER_MINUTE);
    res.setHeader(
      'X-RateLimit-Remaining',
      Math.max(0, API_CALLS_PER_MINUTE - used),
    );
    res.setHeader('X-RateLimit-Reset', secondsLeft);
    if (used <= API_CALLS_PER_MINUTE) return true;
    res.setHeader('Retry-After', secondsLeft);
    throw new HttpException(
      `Limit of ${API_CALLS_PER_MINUTE} calls per minute reached. Try again in ${secondsLeft} seconds.`,
      HttpStatus.TOO_MANY_REQUESTS,
    );
  }
}
