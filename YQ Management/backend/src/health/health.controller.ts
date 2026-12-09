import {
  Controller,
  Get,
  Query,
  NotFoundException,
  ServiceUnavailableException,
} from '@nestjs/common';
import { SkipThrottle } from '@nestjs/throttler';
import { PrismaService } from '../prisma/prisma.service';
import { RedisService } from '../redis/redis.service';
import { isDraining } from '../common/shutdown/graceful-shutdown';
import { evaluateReadiness } from './readiness';
import { CustomDomainService } from '../tenant/custom-domain.service';

@Controller('health')
export class HealthController {
  constructor(
    private readonly prisma: PrismaService,
    private readonly redis: RedisService,
    private readonly customDomainService: CustomDomainService,
  ) {}

  /**
   * Readiness for load balancers: 200 only when Postgres and Redis answer and
   * the process is not draining for shutdown; otherwise 503. /health stays a
   * cheap liveness check.
   */
  @Get('ready')
  @SkipThrottle()
  async ready() {
    const result = await evaluateReadiness({
      db: () => this.prisma.$queryRaw`SELECT 1`,
      redis: () => this.redis.client.ping(),
      isDraining,
    });
    const body = {
      status: result.status,
      checks: result.checks,
      timestamp: new Date().toISOString(),
    };
    if (!result.ready) throw new ServiceUnavailableException(body);
    return body;
  }

  @Get()
  async check(@Query('domain') domain?: string) {
    if (domain) {
      const allowed =
        await this.customDomainService.isCaddyAllowedDomain(domain);
      if (!allowed) {
        throw new NotFoundException('Domain not recognized');
      }
    }
    return { status: 'ok', timestamp: new Date().toISOString() };
  }
}
