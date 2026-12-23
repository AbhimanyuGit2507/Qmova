import { InjectQueue } from '@nestjs/bullmq';
import { Injectable, Logger } from '@nestjs/common';
import type { Queue } from 'bullmq';
import { readFile } from 'fs/promises';
import { join } from 'path';
import { PrismaService } from '../prisma/prisma.service';
import { withRlsBypass } from '../prisma/with-tenant';

export const OPS_QUEUES = [
  'queue_webhooks',
  'queue_whatsapp',
  'whatsapp',
  'whatsapp-webhooks',
  'communication',
  'google_calendar_sync',
] as const;
export type OpsQueue = (typeof OPS_QUEUES)[number];

export const BACKUP_JOBS = [
  'backup-db',
  'backup-offsite',
  'restore-test',
] as const;
export type BackupJob = (typeof BACKUP_JOBS)[number];

/** Written by scripts/backup/status.sh in the backup containers. */
export interface BackupStatus {
  ok: boolean;
  lastAttempt: number;
  lastSuccess: number;
  note: string;
}

export interface OutboxMetrics {
  pending: number;
  failed: number;
  recentlyFailed: number;
  lagSeconds: number;
  activeVisits: number;
}

const ACTIVE_VISIT_STATES = [
  'WAITING',
  'CHECKED_IN',
  'CALLED',
  'IN_SERVICE',
] as const;

/** One place that measures the platform, for /health/metrics and the alerts. */
@Injectable()
export class OpsMetricsService {
  private readonly logger = new Logger(OpsMetricsService.name);
  private readonly queues: Record<OpsQueue, Queue>;

  constructor(
    private readonly prisma: PrismaService,
    @InjectQueue('queue_webhooks') webhooks: Queue,
    @InjectQueue('queue_whatsapp') whatsappLifecycle: Queue,
    @InjectQueue('whatsapp') whatsapp: Queue,
    @InjectQueue('whatsapp-webhooks') whatsappInbound: Queue,
    @InjectQueue('communication') communication: Queue,
    @InjectQueue('google_calendar_sync') googleCalendar: Queue,
  ) {
    this.queues = {
      queue_webhooks: webhooks,
      queue_whatsapp: whatsappLifecycle,
      whatsapp,
      'whatsapp-webhooks': whatsappInbound,
      communication,
      google_calendar_sync: googleCalendar,
    };
  }

  /** `since` bounds "recently failed" events. */
  outbox(since: Date): Promise<OutboxMetrics> {
    return withRlsBypass(this.prisma, async (tx) => {
      const [pending, failed, recentlyFailed, oldest, activeVisits] =
        await Promise.all([
          tx.outboxEvent.count({ where: { status: 'PENDING' } }),
          tx.outboxEvent.count({ where: { status: 'FAILED' } }),
          tx.outboxEvent.count({
            where: { status: 'FAILED', createdAt: { gte: since } },
          }),
          tx.outboxEvent.findFirst({
            where: { status: 'PENDING' },
            orderBy: { createdAt: 'asc' },
            select: { createdAt: true },
          }),
          tx.visit.count({
            where: { currentState: { in: [...ACTIVE_VISIT_STATES] } },
          }),
        ]);
      return {
        pending,
        failed,
        recentlyFailed,
        activeVisits,
        lagSeconds: oldest
          ? Math.max(0, (Date.now() - oldest.createdAt.getTime()) / 1000)
          : 0,
      };
    });
  }

  /** Jobs that gave up after all retries, counted from `since`, per queue. */
  async failedJobs(since: Date): Promise<Record<OpsQueue, number>> {
    const counts = await Promise.all(
      OPS_QUEUES.map(async (name) => {
        // Newest first; 200 is plenty to know that something is wrong.
        const jobs = await this.queues[name].getFailed(0, 199);
        const recent = jobs.filter(
          (job) => job && (job.finishedOn ?? 0) >= since.getTime(),
        );
        return [name, recent.length] as const;
      }),
    );
    return Object.fromEntries(counts) as Record<OpsQueue, number>;
  }

  /** Jobs waiting to run, per queue. */
  async waitingJobs(): Promise<Record<OpsQueue, number>> {
    const counts = await Promise.all(
      OPS_QUEUES.map(
        async (name) =>
          [name, await this.queues[name].getWaitingCount()] as const,
      ),
    );
    return Object.fromEntries(counts) as Record<OpsQueue, number>;
  }

  /**
   * Last result of each backup job, null when it never reported. Undefined when
   * this server is not set up to report backups (local development).
   */
  async backups(): Promise<Record<BackupJob, BackupStatus | null> | undefined> {
    const dir = process.env.OPS_STATUS_DIR?.trim();
    if (!dir) return undefined;
    const statuses = await Promise.all(
      BACKUP_JOBS.map(
        async (job) =>
          [job, await this.readStatus(join(dir, `${job}.json`))] as const,
      ),
    );
    return Object.fromEntries(statuses) as Record<
      BackupJob,
      BackupStatus | null
    >;
  }

  private async readStatus(file: string): Promise<BackupStatus | null> {
    try {
      return JSON.parse(await readFile(file, 'utf8')) as BackupStatus;
    } catch (err) {
      if ((err as NodeJS.ErrnoException).code !== 'ENOENT') {
        this.logger.warn(`Unreadable backup status ${file}`);
      }
      return null;
    }
  }
}
