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

@Controller('health')
export class HealthController {
  constructor(
    private readonly prisma: PrismaService,
    private readonly redis: RedisService,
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
      // Allow base domains and localhost explicitly
      const baseDomain = process.env.BASE_DOMAIN || process.env.DOMAIN_BASE;
      if (
        domain.includes('localhost') ||
        (baseDomain && domain === baseDomain) ||
        domain === 'qmova.app' ||
        domain === 'www.qmova.app'
      ) {
        return { status: 'ok', timestamp: new Date().toISOString() };
      }

      // Check if domain matches a known tenant subdomain
      const subdomain = domain.split('.')[0];
      const tenant = await this.prisma.tenant.findUnique({
        where: { subdomain },
      });

      if (!tenant) {
        throw new NotFoundException('Domain not recognized');
      }
    }
    return { status: 'ok', timestamp: new Date().toISOString() };
  }
}
