import { Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { toZonedTime } from 'date-fns-tz';
import { PrismaService } from '../prisma/prisma.service';
import { WeeklyReport, lastFullWeek, summarise } from './weekly-report';

export const validZone = (timezone?: string | null) => {
  const zone = timezone || 'UTC';
  return Number.isNaN(toZonedTime(new Date(), zone).getTime()) ? 'UTC' : zone;
};

/** Last week in numbers. TeamAlertsService decides who gets it and when. */
@Injectable()
export class WeeklyReportService {
  constructor(private readonly prisma: PrismaService) {}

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
