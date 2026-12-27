import {
  Controller,
  Get,
  Header,
  Query,
  NotFoundException,
  ServiceUnavailableException,
  UseGuards,
} from '@nestjs/common';
import { SkipThrottle } from '@nestjs/throttler';
import { PrismaService } from '../prisma/prisma.service';
import { RedisService } from '../redis/redis.service';
import { isDraining } from '../common/shutdown/graceful-shutdown';
import { MetricsTokenGuard } from './metrics-token.guard';
import { OpsMetricsService } from './ops-metrics.service';
import { evaluateReadiness } from './readiness';
import { CustomDomainService } from '../tenant/custom-domain.service';

@Controller('health')
export class HealthController {
  constructor(
    private readonly prisma: PrismaService,
    private readonly redis: RedisService,
    private readonly customDomainService: CustomDomainService,
    private readonly ops: OpsMetricsService,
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
  @UseGuards(MetricsTokenGuard)
  @Header('Content-Type', 'text/plain; version=0.0.4; charset=utf-8')
  async metrics(): Promise<string> {
    const mem = process.memoryUsage();
    const lastHour = new Date(Date.now() - 60 * 60 * 1000);
    // A part that cannot be read is left out: reporting 0 would look healthy.
    const [outbox, waiting, failed, backups] = await Promise.all([
      this.ops.outbox(lastHour).catch(() => undefined),
      this.ops.waitingJobs().catch(() => undefined),
      this.ops.failedJobs(lastHour).catch(() => undefined),
      this.ops.backups(),
    ]);

    const lines: string[] = [];
    const gauge = (
      name: string,
      help: string,
      values: Array<[value: number | string, label?: string]>,
    ) => {
      if (values.length === 0) return;
      lines.push(`# HELP ${name} ${help}`, `# TYPE ${name} gauge`);
      for (const [value, label] of values) {
        lines.push(`${name}${label ? `{${label}}` : ''} ${value}`);
      }
    };
    const perQueue = (counts?: Record<string, number>) =>
      Object.entries(counts ?? {}).map(([queue, n]): [number, string] => [
        n,
        `queue="${queue}"`,
      ]);

    gauge('qmova_process_uptime_seconds', 'Process uptime in seconds', [
      [process.uptime().toFixed(2)],
    ]);
    gauge('qmova_process_rss_bytes', 'Resident set size in bytes', [[mem.rss]]);
    gauge('qmova_process_heap_used_bytes', 'Heap used in bytes', [
      [mem.heapUsed],
    ]);
    if (outbox) {
      gauge('qmova_outbox_pending_total', 'Pending outbox events', [
        [outbox.pending],
      ]);
      gauge('qmova_outbox_failed_total', 'Failed outbox events', [
        [outbox.failed],
      ]);
      gauge(
        'qmova_outbox_oldest_pending_age_seconds',
        'Age in seconds of the oldest pending outbox event',
        [[outbox.lagSeconds.toFixed(2)]],
      );
      gauge(
        'qmova_active_visits_total',
        'Currently active visits across queues',
        [[outbox.activeVisits]],
      );
    }
    gauge('qmova_jobs_waiting', 'Background jobs waiting', perQueue(waiting));
    gauge(
      'qmova_jobs_failed_last_hour',
      'Background jobs that gave up in the last hour',
      perQueue(failed),
    );
    gauge(
      'qmova_backup_last_success_timestamp_seconds',
      'When each backup job last succeeded (0 = never)',
      Object.entries(backups ?? {}).map(([job, status]): [number, string] => [
        status?.lastSuccess ?? 0,
        `job="${job}"`,
      ]),
    );
    return lines.join('\n') + '\n';
  }

  /**
   * Alive, and the question the proxy asks before it gets a certificate
   * (Caddyfile, on_demand_tls). All its questions come from one address, so a
   * limit per caller would let a flood of made-up names block real businesses.
   */
  @Get()
  @SkipThrottle()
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
