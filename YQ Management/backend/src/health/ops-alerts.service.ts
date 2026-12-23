import { Injectable, Logger } from '@nestjs/common';
import { Cron } from '@nestjs/schedule';
import { SingleInstance } from '../common/cron/single-instance.decorator';
import { EmailService } from '../email/email.service';
import { RedisService } from '../redis/redis.service';
import { evaluateOps, OpsAlert, OpsSnapshot } from './ops-alert-rules';
import { OpsMetricsService } from './ops-metrics.service';

const ACTIVE_KEY = 'ops-alerts:active';
const REPEAT_AFTER_MS = 12 * 60 * 60 * 1000;
const RECENT_MS = 60 * 60 * 1000;
// Containers start together; give the first backup time to finish.
const BACKUP_GRACE_SECONDS = 30 * 60;

const escapeHtml = (s: string) =>
  s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

/**
 * Tells the operator when the platform is unwell, by email (ALERT_EMAIL,
 * comma separated) and/or a webhook (ALERT_WEBHOOK_URL; the body suits Slack,
 * Discord and generic receivers). Total outages are caught from outside by
 * .github/workflows/uptime.yml, because a dead server cannot send alerts.
 */
@Injectable()
export class OpsAlertsService {
  private readonly logger = new Logger(OpsAlertsService.name);

  constructor(
    private readonly metrics: OpsMetricsService,
    private readonly redis: RedisService,
    private readonly email: EmailService,
  ) {}

  @Cron('30 */5 * * * *')
  @SingleInstance('OpsAlertsService.check', 280)
  async check(): Promise<void> {
    await this.report(evaluateOps(await this.snapshot()));
  }

  private async snapshot(): Promise<OpsSnapshot> {
    const now = new Date();
    const since = new Date(now.getTime() - RECENT_MS);
    const unreachable: string[] = [];
    const measure = async <T>(part: string, fn: () => Promise<T>) => {
      try {
        return await fn();
      } catch (err) {
        this.logger.error(`Could not measure ${part}`, err);
        unreachable.push(part);
        return undefined;
      }
    };
    const [outbox, failedJobs, waitingJobs, backups] = await Promise.all([
      measure('the database', () => this.metrics.outbox(since)),
      measure('failed jobs', () => this.metrics.failedJobs(since)),
      measure('waiting jobs', () => this.metrics.waitingJobs()),
      process.uptime() < BACKUP_GRACE_SECONDS
        ? undefined
        : this.metrics.backups(),
    ]);
    return {
      now,
      outbox,
      failedJobs,
      waitingJobs,
      backups,
      offsiteExpected: process.env.OFFSITE_BACKUP_EXPECTED === 'true',
      unreachable,
    };
  }

  /** Sends new, repeated (12 h) and resolved alerts; remembers them in Redis. */
  async report(alerts: OpsAlert[]): Promise<void> {
    const sentAt = await this.redis.client.hgetall(ACTIVE_KEY);
    const now = Date.now();
    const due = alerts.filter(
      (a) => !sentAt[a.key] || now - Number(sentAt[a.key]) > REPEAT_AFTER_MS,
    );
    const resolved = Object.keys(sentAt).filter(
      (key) =>
        !alerts.some((a) => a.key === key) &&
        // Nothing was measured during an outage, so nothing is known to be fixed.
        !alerts.some((a) => a.key.startsWith('unreachable:')),
    );
    if (due.length === 0 && resolved.length === 0) return;

    const lines = [
      ...due.map((a) => a.message),
      ...resolved.map((key) => `Resolved: ${key}`),
    ];
    const subject = due.length
      ? `Qmova needs attention: ${due[0].message}`.slice(0, 150)
      : 'Qmova is healthy again';
    if (!(await this.deliver(subject, lines))) return; // Try again next time.

    if (due.length) {
      await this.redis.client.hset(
        ACTIVE_KEY,
        Object.fromEntries(due.map((a) => [a.key, String(now)])),
      );
    }
    if (resolved.length) await this.redis.client.hdel(ACTIVE_KEY, ...resolved);
  }

  /** True when at least one channel took the message. */
  private async deliver(subject: string, lines: string[]): Promise<boolean> {
    const site = process.env.APP_URL ?? '';
    const text = [subject, '', ...lines.map((l) => `- ${l}`), '', site].join(
      '\n',
    );
    this.logger.error(text);
    const to = (process.env.ALERT_EMAIL ?? '')
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    const hook = process.env.ALERT_WEBHOOK_URL?.trim();
    if (!to.length && !hook) return true; // The log line is all there is.

    const results = await Promise.all([
      to.length ? this.sendEmail(to, subject, text) : false,
      hook ? this.sendHook(hook, subject, text, lines) : false,
    ]);
    return results.some(Boolean);
  }

  private async sendEmail(to: string[], subject: string, text: string) {
    const res = await this.email.sendViaSes({
      to,
      subject,
      textContent: text,
      htmlContent: `<pre style="font: 14px sans-serif; white-space: pre-wrap">${escapeHtml(text)}</pre>`,
    });
    // "mocked" means no mail provider is configured: nobody received it.
    return res.success && !res.mocked;
  }

  private async sendHook(
    url: string,
    subject: string,
    text: string,
    lines: string[],
  ) {
    try {
      const res = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text, content: text, subject, alerts: lines }),
        signal: AbortSignal.timeout(10_000),
      });
      if (!res.ok) this.logger.error(`Alert webhook answered ${res.status}`);
      return res.ok;
    } catch (err) {
      // The URL usually contains a secret, so log only the reason.
      this.logger.error(`Alert webhook failed: ${(err as Error).name}`);
      return false;
    }
  }
}
