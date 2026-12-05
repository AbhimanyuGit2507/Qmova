import { createHash } from 'crypto';
import { Injectable, Logger, Optional } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { fromZonedTime, formatInTimeZone, toZonedTime } from 'date-fns-tz';
import { PrismaService } from '../prisma/prisma.service';
import { RedisService } from '../redis/redis.service';
import {
  BranchScopedUser,
  assertLocationAllowed,
  getBranchScope,
} from '../membership/branch-scope.util';

/** One grouped-SQL row: sums and counts, never averages, so totals stay exact. */
export interface RollupRow {
  locationId: string;
  visits: number;
  scheduled: number;
  completed: number;
  noShows: number;
  cancelled: number;
  waitSecs: number;
  waitCount: number;
  serviceSecs: number;
  serviceCount: number;
  ratingSum: number;
  ratingCount: number;
}

export interface BranchKpis {
  visits: number;
  scheduled: number;
  completed: number;
  noShows: number;
  cancelled: number;
  /** noShows / visits, 0..1 */
  noShowRate: number;
  /** completed / visits, 0..1 */
  completionRate: number;
  avgWaitMins: number;
  avgServiceMins: number;
  /** null when nobody rated */
  rating: number | null;
  ratingCount: number;
}

export interface BranchRollupEntry extends BranchKpis {
  locationId: string;
  name: string;
  /** share of the organisation's visits, 0..1 */
  visitShare: number;
}

export interface BranchRollupResult {
  timeframe: string;
  tz: string;
  range: { start: string; end: string };
  branches: BranchRollupEntry[];
  total: BranchKpis;
}

const round1 = (n: number) => Math.round(n * 10) / 10;
const round3 = (n: number) => Math.round(n * 1000) / 1000;

function emptyRow(locationId: string): RollupRow {
  return {
    locationId,
    visits: 0,
    scheduled: 0,
    completed: 0,
    noShows: 0,
    cancelled: 0,
    waitSecs: 0,
    waitCount: 0,
    serviceSecs: 0,
    serviceCount: 0,
    ratingSum: 0,
    ratingCount: 0,
  };
}

function kpisFromRow(r: RollupRow): BranchKpis {
  return {
    visits: r.visits,
    scheduled: r.scheduled,
    completed: r.completed,
    noShows: r.noShows,
    cancelled: r.cancelled,
    noShowRate: r.visits > 0 ? round3(r.noShows / r.visits) : 0,
    completionRate: r.visits > 0 ? round3(r.completed / r.visits) : 0,
    avgWaitMins: r.waitCount > 0 ? round1(r.waitSecs / r.waitCount / 60) : 0,
    avgServiceMins:
      r.serviceCount > 0 ? round1(r.serviceSecs / r.serviceCount / 60) : 0,
    rating: r.ratingCount > 0 ? round1(r.ratingSum / r.ratingCount) : null,
    ratingCount: r.ratingCount,
  };
}

/**
 * Turn grouped rows into the response. Branches without visits still appear
 * (zeros); the organisation total is computed from the summed counts, not
 * from the branch averages. Branches are sorted by visits, busiest first.
 */
export function shapeRollup(
  locations: { id: string; name: string }[],
  rows: RollupRow[],
): { branches: BranchRollupEntry[]; total: BranchKpis } {
  const byLocation = new Map(rows.map((r) => [r.locationId, r]));
  const totalRow = emptyRow('total');
  const ordered = locations.map((l) => ({
    loc: l,
    row: byLocation.get(l.id) ?? emptyRow(l.id),
  }));
  for (const { row } of ordered) {
    (Object.keys(totalRow) as (keyof RollupRow)[]).forEach((k) => {
      if (k !== 'locationId') {
        totalRow[k] += row[k];
      }
    });
  }
  const branches = ordered
    .map(({ loc, row }) => ({
      locationId: loc.id,
      name: loc.name,
      ...kpisFromRow(row),
      visitShare:
        totalRow.visits > 0 ? round3(row.visits / totalRow.visits) : 0,
    }))
    .sort((a, b) => b.visits - a.visits || a.name.localeCompare(b.name));
  return { branches, total: kpisFromRow(totalRow) };
}

/** Same windows the dashboard uses, resolved in the caller's timezone. */
export function resolveRollupRange(
  timeframe: string,
  tz: string,
  startInput?: string,
  endInput?: string,
  now: Date = new Date(),
): { start: Date; end: Date } {
  const todayStr = formatInTimeZone(now, tz, 'yyyy-MM-dd');
  const endOfToday = fromZonedTime(`${todayStr}T23:59:59.999`, tz);
  const dayStart = (s: string) => fromZonedTime(`${s}T00:00:00.000`, tz);

  if (startInput) {
    const s = formatInTimeZone(new Date(startInput), tz, 'yyyy-MM-dd');
    const e = formatInTimeZone(
      new Date(endInput || startInput),
      tz,
      'yyyy-MM-dd',
    );
    return { start: dayStart(s), end: fromZonedTime(`${e}T23:59:59.999`, tz) };
  }

  const daysBack = (n: number) => {
    const d = toZonedTime(now, tz);
    d.setDate(d.getDate() - n);
    return dayStart(formatInTimeZone(d, tz, 'yyyy-MM-dd'));
  };

  switch (timeframe) {
    case '7d':
    case 'week':
      return { start: daysBack(6), end: endOfToday };
    case '30d':
    case 'month':
      return { start: daysBack(29), end: endOfToday };
    case '90d':
      return { start: daysBack(89), end: endOfToday };
    case 'year':
    case '1y':
      return { start: daysBack(364), end: endOfToday };
    case 'all':
      return { start: new Date(0), end: endOfToday };
    case 'today':
    default:
      return { start: dayStart(todayStr), end: endOfToday };
  }
}

@Injectable()
export class BranchRollupService {
  private readonly logger = new Logger(BranchRollupService.name);

  constructor(
    private readonly prisma: PrismaService,
    @Optional() private readonly redisService?: RedisService,
  ) {}

  /**
   * Per-branch KPIs plus an organisation total. A person limited to some
   * branches only sees (and is only totalled over) those branches. Cached
   * briefly under the `analytics:` prefix like the dashboard.
   */
  async getRollup(
    user: BranchScopedUser & { tenantId: string },
    opts: {
      timeframe?: string;
      tz?: string;
      startDate?: string;
      endDate?: string;
      locationIds?: string[];
    } = {},
  ): Promise<BranchRollupResult> {
    const timeframe = opts.timeframe || 'today';
    const tz = opts.tz || 'UTC';
    const tenantId = user.tenantId;
    const scope = getBranchScope(user);

    // Branches in play: requested ∩ allowed.
    const requested = (opts.locationIds ?? []).filter(
      (id) => id && id !== 'all',
    );
    requested.forEach((id) => assertLocationAllowed(user, id));

    const key = this.cacheKey(tenantId, [
      timeframe,
      tz,
      opts.startDate,
      opts.endDate,
      scope.all ? 'all' : [...scope.locationIds].sort().join(','),
      [...requested].sort().join(','),
    ]);
    const redis = this.redisService?.client;
    if (redis) {
      try {
        const hit = await redis.get(key);
        if (hit) return JSON.parse(hit) as BranchRollupResult;
      } catch (err) {
        this.logger.warn(`Rollup cache read failed: ${(err as Error).message}`);
      }
    }

    const locationFilter: Prisma.LocationWhereInput = { tenantId };
    const ids = requested.length
      ? requested
      : scope.all
        ? undefined
        : scope.locationIds;
    if (ids) locationFilter.id = { in: ids };

    const locations = await this.prisma.location.findMany({
      where: locationFilter,
      select: { id: true, name: true },
      orderBy: { name: 'asc' },
    });

    const { start, end } = resolveRollupRange(
      timeframe,
      tz,
      opts.startDate,
      opts.endDate,
    );
    const rows = locations.length
      ? await this.queryRows(
          tenantId,
          locations.map((l) => l.id),
          start,
          end,
        )
      : [];

    const result: BranchRollupResult = {
      timeframe,
      tz,
      range: { start: start.toISOString(), end: end.toISOString() },
      ...shapeRollup(locations, rows),
    };

    if (redis) {
      const closed = end.getTime() < Date.now() - 24 * 3600 * 1000;
      redis
        .set(key, JSON.stringify(result), 'EX', closed ? 900 : 60)
        .catch((err: Error) =>
          this.logger.warn(`Rollup cache write failed: ${err.message}`),
        );
    }
    return result;
  }

  /** One GROUP BY over the Visit table; mirrors the dashboard's KPI definitions. */
  private async queryRows(
    tenantId: string,
    locationIds: string[],
    start: Date,
    end: Date,
  ): Promise<RollupRow[]> {
    const raw = await this.prisma.$queryRaw<any[]>`
      SELECT
        "locationId",
        COUNT(CASE WHEN NOT ("currentState" IN ('SCHEDULED', 'CREATED') AND "checkInTime" IS NULL AND "actualArrival" IS NULL AND "serviceStart" IS NULL) THEN 1 END)::int AS visits,
        COUNT(CASE WHEN ("currentState" IN ('SCHEDULED', 'CREATED') AND "checkInTime" IS NULL AND "actualArrival" IS NULL AND "serviceStart" IS NULL) THEN 1 END)::int AS scheduled,
        COUNT(CASE WHEN "currentState" = 'COMPLETED' THEN 1 END)::int AS completed,
        COUNT(CASE WHEN "currentState" = 'NO_SHOW' THEN 1 END)::int AS no_shows,
        COUNT(CASE WHEN "currentState" = 'CANCELLED' THEN 1 END)::int AS cancelled,
        COALESCE(SUM(
          CASE WHEN ("serviceStart" IS NOT NULL OR "completedAt" IS NOT NULL) AND "currentState" NOT IN ('NO_SHOW', 'CANCELLED', 'MISSED')
            THEN EXTRACT(EPOCH FROM (COALESCE("serviceStart", "completedAt") - COALESCE("waitingStart", "checkInTime", "actualArrival", "createdAt")))
            ELSE 0 END
        ), 0)::float AS wait_secs,
        COUNT(CASE WHEN ("serviceStart" IS NOT NULL OR "completedAt" IS NOT NULL) AND "currentState" NOT IN ('NO_SHOW', 'CANCELLED', 'MISSED') THEN 1 END)::int AS wait_count,
        COALESCE(SUM(
          CASE WHEN "completedAt" IS NOT NULL AND "currentState" = 'COMPLETED'
            THEN EXTRACT(EPOCH FROM ("completedAt" - COALESCE("serviceStart", "waitingStart", "checkInTime", "createdAt")))
            ELSE 0 END
        ), 0)::float AS service_secs,
        COUNT(CASE WHEN "completedAt" IS NOT NULL AND "currentState" = 'COMPLETED' THEN 1 END)::int AS service_count,
        COALESCE(SUM(rating), 0)::float AS rating_sum,
        COUNT(rating)::int AS rating_count
      FROM "Visit"
      WHERE "tenantId" = ${tenantId}
        AND "locationId" IN (${Prisma.join(locationIds)})
        AND (
          ("scheduledTime" IS NOT NULL AND "scheduledTime" >= ${start} AND "scheduledTime" <= ${end})
          OR ("scheduledTime" IS NULL AND "createdAt" >= ${start} AND "createdAt" <= ${end})
          OR ("checkInTime" >= ${start} AND "checkInTime" <= ${end})
          OR ("actualArrival" >= ${start} AND "actualArrival" <= ${end})
        )
      GROUP BY "locationId"
    `;
    return raw.map((r) => ({
      locationId: r.locationId,
      visits: Number(r.visits ?? 0),
      scheduled: Number(r.scheduled ?? 0),
      completed: Number(r.completed ?? 0),
      noShows: Number(r.no_shows ?? 0),
      cancelled: Number(r.cancelled ?? 0),
      waitSecs: Number(r.wait_secs ?? 0),
      waitCount: Number(r.wait_count ?? 0),
      serviceSecs: Number(r.service_secs ?? 0),
      serviceCount: Number(r.service_count ?? 0),
      ratingSum: Number(r.rating_sum ?? 0),
      ratingCount: Number(r.rating_count ?? 0),
    }));
  }

  private cacheKey(tenantId: string, parts: (string | undefined)[]): string {
    const digest = createHash('sha1')
      .update(parts.map((p) => p ?? '').join('|'))
      .digest('hex')
      .slice(0, 20);
    return `analytics:rollup:${tenantId}:${digest}`;
  }
}
