import {
  Controller,
  Get,
  Header,
  Query,
  NotFoundException,
  ServiceUnavailableException,
} from '@nestjs/common';
import { SkipThrottle } from '@nestjs/throttler';
import { PrismaService } from '../prisma/prisma.service';
import { withRlsBypass } from '../prisma/with-tenant';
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

  @Get('metrics')
  @SkipThrottle()
  @Header('Content-Type', 'text/plain; version=0.0.4; charset=utf-8')
  async metrics(): Promise<string> {
    const mem = process.memoryUsage();
    let outboxPending = 0;
    let outboxFailed = 0;
    let outboxLagSeconds = 0;
    let activeVisits = 0;

    try {
      const counts = await withRlsBypass(this.prisma, async (tx) => {
        const [pending, failed, oldestPending, active] = await Promise.all([
          tx.outboxEvent.count({ where: { status: 'PENDING' } }),
          tx.outboxEvent.count({ where: { status: 'FAILED' } }),
          tx.outboxEvent.findFirst({
            where: { status: 'PENDING' },
            orderBy: { createdAt: 'asc' },
            select: { createdAt: true },
          }),
          tx.visit.count({
            where: {
              currentState: {
                in: ['WAITING', 'CHECKED_IN', 'CALLED', 'IN_SERVICE'],
              },
            },
          }),
        ]);
        const lag = oldestPending
          ? Math.max(0, (Date.now() - oldestPending.createdAt.getTime()) / 1000)
          : 0;
        return { pending, failed, lag, active };
      });
      outboxPending = counts.pending;
      outboxFailed = counts.failed;
      outboxLagSeconds = counts.lag;
      activeVisits = counts.active;
    } catch {
      // Return runtime process metrics even if DB is momentarily unavailable.
    }

    return [
      '# HELP qmova_process_uptime_seconds Process uptime in seconds',
      '# TYPE qmova_process_uptime_seconds gauge',
      `qmova_process_uptime_seconds ${process.uptime().toFixed(2)}`,
      '# HELP qmova_process_rss_bytes Resident set size in bytes',
      '# TYPE qmova_process_rss_bytes gauge',
      `qmova_process_rss_bytes ${mem.rss}`,
      '# HELP qmova_process_heap_used_bytes Heap used in bytes',
      '# TYPE qmova_process_heap_used_bytes gauge',
      `qmova_process_heap_used_bytes ${mem.heapUsed}`,
      '# HELP qmova_outbox_pending_total Pending outbox events',
      '# TYPE qmova_outbox_pending_total gauge',
      `qmova_outbox_pending_total ${outboxPending}`,
      '# HELP qmova_outbox_failed_total Failed outbox events',
      '# TYPE qmova_outbox_failed_total gauge',
      `qmova_outbox_failed_total ${outboxFailed}`,
      '# HELP qmova_outbox_oldest_pending_age_seconds Age in seconds of the oldest pending outbox event',
      '# TYPE qmova_outbox_oldest_pending_age_seconds gauge',
      `qmova_outbox_oldest_pending_age_seconds ${outboxLagSeconds.toFixed(2)}`,
      '# HELP qmova_active_visits_total Currently active visits across queues',
      '# TYPE qmova_active_visits_total gauge',
      `qmova_active_visits_total ${activeVisits}`,
      '',
    ].join('\n');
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
