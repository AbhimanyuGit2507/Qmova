import type {
  BackupJob,
  BackupStatus,
  OpsQueue,
  OutboxMetrics,
} from './ops-metrics.service';

export interface OpsSnapshot {
  now: Date;
  outbox?: OutboxMetrics;
  failedJobs?: Record<OpsQueue, number>;
  waitingJobs?: Record<OpsQueue, number>;
  backups?: Record<BackupJob, BackupStatus | null>;
  offsiteExpected: boolean;
  /** Parts that could not be measured, e.g. "database". */
  unreachable: string[];
}

export interface OpsAlert {
  /** Stable name, used to avoid repeating the same alert. */
  key: string;
  message: string;
}

const HOUR = 3600;
const LIMITS = {
  outboxLagSeconds: 5 * 60,
  outboxRecentFailures: 5,
  failedJobs: 5,
  waitingJobs: 500,
  backupMaxAgeHours: 30,
  offsiteMaxAgeHours: 14,
  restoreTestMaxAgeHours: 9 * 24,
};

// A business's own broken webhook address fails here; that is theirs to fix.
const NOT_OURS: OpsQueue[] = ['queue_webhooks'];

const BACKUPS: Record<BackupJob, { label: string; maxAgeHours: number }> = {
  'backup-db': {
    label: 'Database backup',
    maxAgeHours: LIMITS.backupMaxAgeHours,
  },
  'backup-offsite': {
    label: 'Off-site backup copy',
    maxAgeHours: LIMITS.offsiteMaxAgeHours,
  },
  'restore-test': {
    label: 'Backup restore test',
    maxAgeHours: LIMITS.restoreTestMaxAgeHours,
  },
};

/** Which alerts are active for what was measured. Pure, so it is easy to test. */
export function evaluateOps(s: OpsSnapshot): OpsAlert[] {
  const alerts: OpsAlert[] = s.unreachable.map((part) => ({
    key: `unreachable:${part}`,
    message: `Could not read ${part} while checking the platform.`,
  }));

  if (s.outbox && s.outbox.lagSeconds > LIMITS.outboxLagSeconds) {
    alerts.push({
      key: 'outbox-lag',
      message: `Customer updates are delayed: the oldest has waited ${Math.round(s.outbox.lagSeconds / 60)} minutes (${s.outbox.pending} waiting).`,
    });
  }
  if (s.outbox && s.outbox.recentlyFailed >= LIMITS.outboxRecentFailures) {
    alerts.push({
      key: 'outbox-failed',
      message: `${s.outbox.recentlyFailed} customer updates failed in the last hour.`,
    });
  }

  for (const [queue, count] of Object.entries(s.failedJobs ?? {})) {
    if (NOT_OURS.includes(queue as OpsQueue) || count < LIMITS.failedJobs) {
      continue;
    }
    alerts.push({
      key: `jobs-failed:${queue}`,
      message: `${count} background jobs in "${queue}" gave up in the last hour.`,
    });
  }
  for (const [queue, count] of Object.entries(s.waitingJobs ?? {})) {
    if (count < LIMITS.waitingJobs) continue;
    alerts.push({
      key: `jobs-waiting:${queue}`,
      message: `${count} background jobs are waiting in "${queue}".`,
    });
  }

  for (const [job, status] of Object.entries(s.backups ?? {})) {
    const { label, maxAgeHours } = BACKUPS[job as BackupJob];
    if (!status && job === 'backup-offsite' && !s.offsiteExpected) continue;
    const lastSuccess = status?.lastSuccess ?? 0;
    const ageHours = (s.now.getTime() / 1000 - lastSuccess) / HOUR;
    if (lastSuccess && ageHours <= maxAgeHours) {
      // A failed restore test means the backups may be useless: say so at once
      // instead of waiting for the last good one to age.
      if (job !== 'restore-test' || status?.ok) continue;
    }
    alerts.push({
      key: `backup:${job}`,
      message:
        `${label} ${lastSuccess ? `last worked ${Math.round(ageHours)} hours ago` : 'has not worked yet'}.` +
        (status && !status.ok ? ` Last error: ${status.note}` : ''),
    });
  }
  return alerts;
}
