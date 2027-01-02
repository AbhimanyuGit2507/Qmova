import { Injectable, Logger } from '@nestjs/common';
import { Cron, CronExpression } from '@nestjs/schedule';
import { formatInTimeZone, fromZonedTime } from 'date-fns-tz';
import { validZone } from '../analytics/weekly-report.service';
import { aFewAtOnce } from '../common/a-few-at-once';
import { SingleInstance } from '../common/cron/single-instance.decorator';
import { PrismaService } from '../prisma/prisma.service';
import { RedisService } from '../redis/redis.service';
import { hasWhatsApp } from '../whatsapp/whatsapp-provider';
import { RUNNING_TENANT } from './recipients';
import { TeamAlertsService } from './team-alerts.service';

const MINUTE = 60_000;
/** How long a customer message may stay unread before somebody hears of it. */
export const UNANSWERED_MINS = 30;
/** Businesses whose WhatsApp worked when we last looked. */
const WA_UP = 'team-alerts:whatsapp-up';
const KEEP_DAYS = 90;

/** The parts of alerts that nobody triggers: sending, reports and problems. */
@Injectable()
export class TeamAlertsCron {
  private readonly logger = new Logger(TeamAlertsCron.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly alerts: TeamAlertsService,
    private readonly redis: RedisService,
  ) {}

  @Cron(CronExpression.EVERY_MINUTE)
  @SingleInstance('TeamAlertsCron.flush', 300)
  async flush() {
    await this.alerts.flush();
  }

  @Cron('0 */5 * * * *')
  @SingleInstance('TeamAlertsCron.reports', 280)
  async reports() {
    await this.alerts.queueReports();
  }

  @Cron('30 */5 * * * *')
  @SingleInstance('TeamAlertsCron.look', 280)
  async look() {
    for (const [what, run] of [
      ['messages', () => this.unanswered()],
      ['whatsapp', () => this.whatsapp()],
      ['email', () => this.ownEmail()],
      ['tickets', () => this.tickets()],
    ] as const) {
      try {
        await run();
      } catch (e) {
        this.logger.error(`Looking at ${what}: ${(e as Error).message}`);
      }
    }
  }

  @Cron('0 20 3 * * *')
  @SingleInstance('TeamAlertsCron.cleanUp', 600)
  async cleanUp() {
    await this.prisma.teamAlert.deleteMany({
      where: {
        createdAt: { lt: new Date(Date.now() - KEEP_DAYS * 24 * 60 * MINUTE) },
      },
    });
  }

  async unanswered(now = new Date()) {
    const waiting = await this.prisma.customerConversation.findMany({
      where: {
        status: 'OPEN',
        unreadCount: { gt: 0 },
        lastMessageAt: {
          lt: new Date(now.getTime() - UNANSWERED_MINS * MINUTE),
          gt: new Date(now.getTime() - (UNANSWERED_MINS + 60) * MINUTE),
        },
      },
      select: { id: true, tenantId: true, lastMessageAt: true },
      take: 1000,
    });
    for (const c of waiting)
      await this.alerts.raise({
        tenantId: c.tenantId,
        kind: 'unanswered',
        key: `${c.id}:${c.lastMessageAt.getTime()}`,
        title: 'A customer message waits for an answer',
        body: `Nobody has answered for ${UNANSWERED_MINS} minutes.`,
        path: '/dashboard/inbox',
      });
  }

  /** Down twice in a row, so a short hiccup says nothing. */
  async whatsapp() {
    const redis = this.redis.client;
    const tenants = await this.prisma.tenant.findMany({
      where: RUNNING_TENANT,
    });
    for (const t of tenants) {
      if (hasWhatsApp(t)) {
        await redis.hset(WA_UP, t.id, '0');
        continue;
      }
      const seen = await redis.hget(WA_UP, t.id);
      if (seen === null) continue;
      if (seen === '0') {
        await redis.hset(WA_UP, t.id, '1');
        continue;
      }
      await redis.hdel(WA_UP, t.id);
      await this.alerts.raise({
        tenantId: t.id,
        kind: 'setupProblem',
        key: `whatsapp:${Date.now()}`,
        title: 'WhatsApp is disconnected',
        body: 'Customers get no WhatsApp messages from you until you connect it again. If you turned it off yourself, there is nothing to do.',
        path: '/dashboard/settings/integrations?tab=whatsapp',
      });
    }
  }

  async ownEmail(now = new Date()) {
    const broken = await this.prisma.tenantEmailSettings.findMany({
      where: {
        ownSenderErrorAt: { gt: new Date(now.getTime() - 60 * MINUTE) },
      },
      select: { tenantId: true, ownSenderError: true },
    });
    for (const s of broken)
      await this.alerts.raise({
        tenantId: s.tenantId,
        kind: 'setupProblem',
        key: `email:${now.toISOString().slice(0, 10)}`,
        title: 'Your own email address stopped sending',
        body: `${s.ownSenderError ?? ''} Until you fix it, your emails go out from our address.`.trim(),
        path: '/dashboard/settings/integrations?tab=email',
      });
  }

  async tickets(now = new Date()) {
    const rows = await this.prisma.visit.groupBy({
      by: ['tenantId'],
      where: { createdAt: { gt: new Date(now.getTime() - 10 * MINUTE) } },
    });
    await aFewAtOnce(
      rows,
      5,
      ({ tenantId }) => this.ticketsOf(tenantId, now),
      ({ tenantId }, e) =>
        this.logger.error(`Counting tickets of ${tenantId}: ${e.message}`),
    );
  }

  private async ticketsOf(tenantId: string, now: Date) {
    const [sub, branch] = await Promise.all([
      this.prisma.subscription.findUnique({
        where: { tenantId },
        select: { metadata: true, plan: { select: { limits: true } } },
      }),
      this.prisma.location.findFirst({
        where: { tenantId },
        orderBy: { createdAt: 'asc' },
        select: { timezone: true },
      }),
    ]);
    const max = ticketsADay(sub);
    if (!max) return;
    const zone = validZone(branch?.timezone);
    const day = formatInTimeZone(now, zone, 'yyyy-MM-dd');
    const from = fromZonedTime(`${day}T00:00:00`, zone);
    const range = {
      gte: from,
      lt: new Date(from.getTime() + 24 * 60 * MINUTE),
    };
    const used = await this.prisma.visit.count({
      where: {
        tenantId,
        OR: [
          { scheduledTime: range },
          { scheduledTime: null, createdAt: range },
        ],
      },
    });
    const level = used >= max ? 100 : used >= max * 0.8 ? 80 : 0;
    if (!level) return;
    await this.alerts.raise({
      tenantId,
      kind: 'ticketAllowance',
      key: `${day}:${level}`,
      title:
        level === 100
          ? 'Your tickets for today are used up'
          : `${used} of ${max} tickets used today`,
      body:
        level === 100
          ? `Your plan has ${max} tickets a day. New customers cannot join until tomorrow, unless you choose a bigger plan.`
          : 'When they run out, new customers cannot join until tomorrow. A bigger plan has more.',
      path: '/dashboard/settings/billing',
    });
  }
}

/** Tickets a day in a plan; 0: no limit. The business's own number wins. */
export function ticketsADay(
  sub: { metadata: unknown; plan: { limits: unknown } | null } | null,
): number {
  const asObject = (v: unknown): Record<string, unknown> => {
    const o: unknown = typeof v === 'string' ? JSON.parse(v) : v;
    return o && typeof o === 'object' ? (o as Record<string, unknown>) : {};
  };
  const limits = {
    ...asObject(sub?.plan?.limits),
    ...asObject(asObject(sub?.metadata).customLimits),
  };
  const n = Number(
    limits.dailyTicketCap ?? limits.maxTokens ?? limits.maxVisits,
  );
  return Number.isFinite(n) && n > 0 ? n : 0;
}
