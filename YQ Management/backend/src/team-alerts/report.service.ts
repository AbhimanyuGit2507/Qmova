import { Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { formatInTimeZone } from 'date-fns-tz';
import { isHealthcareBusiness } from '../common/privacy.util';
import { WeeklyReportService } from '../analytics/weekly-report.service';
import {
  headline,
  renderReportHtml,
  reportRows,
} from '../analytics/weekly-report';
import { publicSiteUrl } from '../config/public-identity';
import { sampleVisits } from '../onboarding/sample-data.service';
import { PrismaService } from '../prisma/prisma.service';
import {
  type DailyReport,
  type DayVisit,
  dailyText,
  dayNumbers,
  dayRange,
  nothingHappened,
  renderDailyHtml,
} from './daily-report';

export interface BuiltReport {
  subject: string;
  heading: string;
  preheader: string;
  html: string;
  text: string;
  empty: boolean;
}

/** Longest message part repeated from a customer in an email. */
const WORDS = 300;

@Injectable()
export class ReportService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly weekly: WeeklyReportService,
  ) {}

  async load(
    tenantId: string,
    day: string,
    timezone: string,
    opts: { locationIds?: string[] | null; money?: boolean } = {},
  ): Promise<DailyReport> {
    const at = dayRange(day, timezone);
    const here = opts.locationIds
      ? { locationId: { in: opts.locationIds } }
      : {};
    const tenant = await this.prisma.tenant.findUniqueOrThrow({
      where: { id: tenantId },
      select: { businessType: true },
    });
    const [visits, before, branches, unanswered] = await Promise.all([
      this.visits(tenantId, at.from, at.to, here),
      this.visits(tenantId, at.weekBeforeFrom, at.weekBeforeTo, here),
      this.prisma.location.findMany({
        where: {
          tenantId,
          ...(opts.locationIds ? { id: { in: opts.locationIds } } : {}),
        },
        orderBy: { createdAt: 'asc' },
        select: { id: true, name: true },
      }),
      opts.locationIds
        ? 0
        : this.prisma.customerConversation.count({
            where: { tenantId, status: 'OPEN', unreadCount: { gt: 0 } },
          }),
    ]);
    // What a patient wrote stays inside Qmova.
    const quiet = isHealthcareBusiness(tenant.businessType);
    // A report about yesterday looks at today, one about today at tomorrow.
    const isToday =
      formatInTimeZone(new Date(), timezone, 'yyyy-MM-dd') === day;
    const [money, ahead] = await Promise.all([
      opts.money ? this.money(tenantId, at, opts.locationIds) : undefined,
      this.ahead(tenantId, at.to, at.dayAfterTo, here),
    ]);
    return {
      day,
      timezone,
      now: dayNumbers(visits, timezone),
      before: dayNumbers(before, timezone),
      branches: branches
        .map((b) => ({
          name: b.name,
          now: dayNumbers(
            visits.filter((v) => v.locationId === b.id),
            timezone,
          ),
        }))
        .filter((b) => b.now.served || b.now.noShows),
      money,
      low: visits
        .filter((v) => v.rating && v.rating <= 3)
        .slice(0, 5)
        .map((v) => ({
          rating: v.rating!,
          words: quiet
            ? null
            : (v.feedbackText?.trim().slice(0, WORDS) ?? null),
          ticket: v.displayId,
        })),
      ahead: {
        ...ahead,
        label: isToday ? 'Tomorrow' : 'Today',
      },
      unanswered,
    };
  }

  async daily(
    tenantId: string,
    day: string,
    timezone: string,
    opts: {
      locationIds?: string[] | null;
      money?: boolean;
      alsoToday?: string[];
    },
  ): Promise<BuiltReport> {
    const report = await this.load(tenantId, day, timezone, opts);
    const name = await this.nameOf(tenantId);
    const when = formatInTimeZone(
      dayRange(day, timezone).from,
      timezone,
      'EEEE d MMMM',
    );
    return {
      subject: `${name} on ${when}: ${report.now.served} served${report.now.typicalWait === null ? '' : `, ${report.now.typicalWait} min wait`}`,
      heading: `Your day at ${name}`,
      preheader: `Report for ${when}`,
      html: renderDailyHtml(report, {
        analytics: `${publicSiteUrl()}/dashboard/analytics`,
        alsoToday: opts.alsoToday,
      }),
      text: dailyText(report, opts.alsoToday),
      empty: nothingHappened(report) && !opts.alsoToday?.length,
    };
  }

  async week(
    tenantId: string,
    now: Date,
    locationIds?: string[] | null,
  ): Promise<BuiltReport> {
    const report = await this.weekly.build(tenantId, {
      now,
      locationIds: locationIds ?? undefined,
    });
    const name = await this.nameOf(tenantId);
    return {
      subject: `Your week at ${name}: ${report.current.served} served`,
      heading: `Your week at ${name}`,
      preheader: headline(report),
      html: renderReportHtml(report, {
        analytics: `${publicSiteUrl()}/dashboard/analytics`,
      }),
      text: [
        headline(report),
        ...reportRows(report).map((r) => `${r.label}: ${r.value} (${r.note})`),
      ].join('\n'),
      empty: !report.current.served && !report.current.noShows,
    };
  }

  async nameOf(tenantId: string): Promise<string> {
    const tenant = await this.prisma.tenant.findUnique({
      where: { id: tenantId },
      select: { name: true },
    });
    return tenant?.name || 'your business';
  }

  private async visits(
    tenantId: string,
    from: Date,
    to: Date,
    here: Prisma.VisitWhereInput,
  ): Promise<DayVisit[]> {
    const range = { gte: from, lt: to };
    const rows = await this.prisma.visit.findMany({
      where: {
        tenantId,
        ...here,
        OR: [
          { scheduledTime: range },
          { scheduledTime: null, createdAt: range },
        ],
        NOT: sampleVisits(tenantId),
      },
      select: {
        locationId: true,
        currentState: true,
        waitingStart: true,
        serviceStart: true,
        actualArrival: true,
        checkInTime: true,
        rating: true,
        feedbackText: true,
        displayId: true,
        slaStatus: true,
        service: { select: { name: true } },
      },
    });
    return rows.map(({ service, actualArrival, checkInTime, ...v }) => ({
      ...v,
      arrivedAt: actualArrival ?? checkInTime ?? v.waitingStart,
      serviceName: service.name,
    }));
  }

  private async money(
    tenantId: string,
    at: ReturnType<typeof dayRange>,
    locationIds?: string[] | null,
  ) {
    const sum = async (from: Date, to: Date) => {
      const rows = await this.prisma.bookingPayment.groupBy({
        by: ['currency'],
        where: {
          tenantId,
          createdAt: { gte: from, lt: to },
          status: { in: ['SUCCEEDED', 'PARTIALLY_REFUNDED', 'REFUNDED'] },
          ...(locationIds
            ? {
                OR: [
                  { visit: { locationId: { in: locationIds } } },
                  { appointment: { locationId: { in: locationIds } } },
                ],
              }
            : {}),
        },
        _sum: { amount: true, refundedAmount: true },
      });
      return new Map(
        rows.map((r) => [
          r.currency,
          (r._sum.amount ?? 0) - (r._sum.refundedAmount ?? 0),
        ]),
      );
    };
    const [now, before] = await Promise.all([
      sum(at.from, at.to),
      sum(at.weekBeforeFrom, at.weekBeforeTo),
    ]);
    return [...new Set([...now.keys(), ...before.keys()])].map((currency) => ({
      currency,
      amount: now.get(currency) ?? 0,
      before: before.get(currency) ?? 0,
    }));
  }

  private async ahead(
    tenantId: string,
    from: Date,
    to: Date,
    here: { locationId?: { in: string[] } },
  ): Promise<{ count: number; first: Date | null }> {
    const range = { gte: from, lt: to };
    const [visits, appointments] = await Promise.all([
      this.prisma.visit.aggregate({
        where: {
          tenantId,
          ...here,
          scheduledTime: range,
          currentState: { notIn: ['CANCELLED', 'NO_SHOW', 'PENDING_PAYMENT'] },
          NOT: sampleVisits(tenantId),
        },
        _count: true,
        _min: { scheduledTime: true },
      }),
      this.prisma.appointment.aggregate({
        where: {
          tenantId,
          ...here,
          scheduledStart: range,
          status: { in: ['SCHEDULED', 'CONFIRMED'] },
          visits: { none: {} },
        },
        _count: true,
        _min: { scheduledStart: true },
      }),
    ]);
    const firsts = [
      visits._min.scheduledTime,
      appointments._min.scheduledStart,
    ].filter((d): d is Date => !!d);
    return {
      count: visits._count + appointments._count,
      first: firsts.length
        ? new Date(Math.min(...firsts.map((d) => d.getTime())))
        : null,
    };
  }
}
