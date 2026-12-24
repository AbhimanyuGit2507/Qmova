import { DEFAULT_COLOR } from '../email/tenant-look';
import { Inject, Injectable, Logger } from '@nestjs/common';
import { Cron, CronExpression } from '@nestjs/schedule';
import { Prisma, Role } from '@prisma/client';
import { toZonedTime } from 'date-fns-tz';
import { SingleInstance } from '../common/cron/single-instance.decorator';
import type { EmailProvider } from '../communication/interfaces/email.provider';
import { publicSiteUrl } from '../config/public-identity';
import { renderBaseEmailLayout } from '../email/templates/email-base.template';
import { PrismaService } from '../prisma/prisma.service';
import {
  WeeklyReport,
  headline,
  lastFullWeek,
  renderReportHtml,
  summarise,
} from './weekly-report';

const SEND_HOUR = 7;
const MONDAY = 1;

const validZone = (timezone?: string | null) => {
  const zone = timezone || 'UTC';
  return Number.isNaN(toZonedTime(new Date(), zone).getTime()) ? 'UTC' : zone;
};

/** Sends owners a plain summary of last week at 07:00 on Monday, local time. */
@Injectable()
export class WeeklyReportService {
  private readonly logger = new Logger(WeeklyReportService.name);

  constructor(
    private readonly prisma: PrismaService,
    @Inject('EmailProvider') private readonly email: EmailProvider,
  ) {}

  async build(
    tenantId: string,
    opts: { locationIds?: string[]; now?: Date } = {},
  ): Promise<WeeklyReport> {
    const branch = await this.prisma.location.findFirst({
      where: { tenantId },
      orderBy: { createdAt: 'asc' },
      select: { timezone: true },
    });
    const timezone = validZone(branch?.timezone);
    const { previousFrom, from, to } = lastFullWeek(
      opts.now ?? new Date(),
      timezone,
    );
    const [previous, current] = await Promise.all([
      this.load(tenantId, previousFrom, from, opts.locationIds),
      this.load(tenantId, from, to, opts.locationIds),
    ]);
    return {
      from,
      to,
      timezone,
      current: summarise(current, timezone),
      previous: summarise(previous, timezone),
    };
  }

  @Cron(CronExpression.EVERY_HOUR)
  @SingleInstance('WeeklyReportService.sendDue', 3500)
  async hourly() {
    await this.sendDue(new Date());
  }

  async sendDue(now: Date) {
    const branches = await this.prisma.location.findMany({
      orderBy: { createdAt: 'asc' },
      distinct: ['tenantId'],
      where: {
        tenant: {
          subscriptions: { is: { status: { in: ['ACTIVE', 'TRIAL'] } } },
        },
      },
      select: { tenantId: true, timezone: true },
    });
    for (const branch of branches) {
      const local = toZonedTime(now, validZone(branch.timezone));
      if (local.getDay() !== MONDAY || local.getHours() !== SEND_HOUR) continue;
      try {
        await this.sendTo(branch.tenantId, now);
      } catch (e) {
        this.logger.error(
          `Weekly report failed for ${branch.tenantId}: ${(e as Error).message}`,
        );
      }
    }
  }

  async sendTo(tenantId: string, now = new Date()) {
    const users = await this.prisma.user.findMany({
      where: { tenantId, role: { in: [Role.OWNER, Role.ADMIN] } },
      select: { email: true, personalSettings: true },
    });
    const recipients = users.filter((u) => {
      const settings = u.personalSettings as { weeklyReport?: boolean } | null;
      return u.email && settings?.weeklyReport !== false;
    });
    if (!recipients.length) return 0;

    const report = await this.build(tenantId, { now });
    // A closed or unused week has nothing to say; silence beats a page of zeros.
    if (!report.current.served && !report.current.noShows) return 0;

    const tenant = await this.prisma.tenant.findUnique({
      where: { id: tenantId },
      select: { name: true },
    });
    const name = tenant?.name || 'your business';
    const site = publicSiteUrl();
    const html = renderBaseEmailLayout({
      title: `Your week at ${name}`,
      preheader: headline(report),
      brand: { displayName: 'Qmova', brandColor: DEFAULT_COLOR },
      reason: `You get this email because you run ${name} on Qmova.`,
      bodyHtml: renderReportHtml(report, {
        analytics: `${site}/dashboard/analytics`,
        settings: `${site}/dashboard/settings/personal`,
      }),
    });
    let sent = 0;
    for (const { email } of recipients) {
      const result = await this.email.send({
        to: email,
        subject: `Your week at ${name}: ${report.current.served} served`,
        htmlContent: html,
        textContent: headline(report),
      });
      if (result.success) sent++;
      else this.logger.warn(`Weekly report not sent: ${result.error}`);
    }
    return sent;
  }

  private async load(
    tenantId: string,
    from: Date,
    to: Date,
    locationIds?: string[],
  ) {
    const range = { gte: from, lt: to };
    const where: Prisma.VisitWhereInput = {
      tenantId,
      ...(locationIds ? { locationId: { in: locationIds } } : {}),
      OR: [{ scheduledTime: range }, { scheduledTime: null, createdAt: range }],
    };
    const rows = await this.prisma.visit.findMany({
      where,
      select: {
        currentState: true,
        waitingStart: true,
        serviceStart: true,
        actualArrival: true,
        checkInTime: true,
        rating: true,
        service: { select: { name: true } },
      },
    });
    return rows.map((v) => ({
      currentState: v.currentState,
      waitingStart: v.waitingStart,
      serviceStart: v.serviceStart,
      arrivedAt: v.actualArrival ?? v.checkInTime ?? v.waitingStart,
      rating: v.rating,
      serviceName: v.service.name,
    }));
  }
}
