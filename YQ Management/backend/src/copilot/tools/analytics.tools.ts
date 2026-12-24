import { z } from 'zod';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import { AnalyticsService } from '../../analytics/analytics.service';

// ── ZOD SCHEMAS FOR ANALYTICS TOOLS ────────────────────────────────────────

export const GetKpiOverviewSchema = z.object({
  timeframe: z
    .enum(['today', '7d', '30d', 'month', 'year', 'all'])
    .default('today'),
  locationId: z
    .string()
    .optional()
    .describe('Filter by specific branch/location ID'),
  startDate: z.string().optional(),
  endDate: z.string().optional(),
});

export const GetStageLatencyBreakdownSchema = z.object({
  serviceId: z
    .string()
    .optional()
    .describe('Service ID to filter stage latencies'),
  locationId: z.string().optional(),
  days: z.number().default(7).describe('Lookback window in days'),
});

export const GetConfoundingContextSchema = z.object({
  metricName: z
    .string()
    .describe('Metric being investigated e.g. avg_wait_time, sla_breaches'),
  date: z
    .string()
    .optional()
    .describe('Specific date YYYY-MM-DD or defaults to today'),
  locationId: z.string().optional(),
});

export const SemanticSearchReviewsSchema = z.object({
  query: z
    .string()
    .describe(
      'The topic or complaint to search e.g. "wait room noise", "cold food"',
    ),
  minRating: z.number().min(1).max(5).optional(),
  maxRating: z.number().min(1).max(5).optional(),
  limit: z.number().default(6),
});

export const SearchCustomerRecordsSchema = z.object({
  query: z.string().optional().describe('Phone number or customer name query'),
  minVisits: z.number().optional(),
  limit: z.number().default(10),
});

// ── ANALYTICS TOOLS IMPLEMENTATION ─────────────────────────────────────────

export class AnalyticsTools {
  constructor(
    private readonly prisma: PrismaService,
    private readonly analyticsService: AnalyticsService,
  ) {}

  async getKpiOverview(
    tenantId: string,
    args: z.infer<typeof GetKpiOverviewSchema>,
  ) {
    const raw = await this.analyticsService.getDashboardAnalytics(
      tenantId,
      args.timeframe,
      undefined, // the time zone of the branch
      args.startDate,
      args.endDate,
      args.locationId,
    );

    return {
      timeframe: args.timeframe,
      dateRange: {
        timeframe: args.timeframe,
        startDate: args.startDate,
        endDate: args.endDate,
      },
      kpis: {
        totalVisits: raw.kpis?.totalVisits ?? 0,
        totalScheduled: raw.kpis?.totalScheduled ?? 0,
        totalServed: raw.kpis?.totalServed ?? 0,
        completedVisits: raw.kpis?.totalCompleted ?? 0,
        totalCancelled: raw.kpis?.totalCancelled ?? 0,
        totalNoShow: raw.kpis?.totalNoShow ?? 0,
        avgWaitTimeMins: raw.kpis?.averageWaitTimeMins ?? 0,
        avgServiceDurationMins: raw.kpis?.averageServiceTimeMins ?? 0,
        dropOffRatePct: raw.kpis?.dropOffRate ?? 0,
        csatScore: raw.kpis?.csatScore ?? 0,
        slaViolations: raw.kpis?.slaViolations ?? 0,
      },
      topServices: (raw.servicePerformance || []).slice(0, 5).map((s: any) => ({
        name: s.name,
        visits: s.count,
        avgWaitMins: s.avgMins,
      })),
      topStaff: (raw.staffPerformance || []).slice(0, 5).map((op: any) => ({
        name: op.name,
        served: op.served,
        csat: op.csat,
        avgServiceTimeMins: op.avgServiceTimeMins,
      })),
    };
  }

  async getStageLatencyBreakdown(
    tenantId: string,
    args: z.infer<typeof GetStageLatencyBreakdownSchema>,
  ) {
    const sinceDate = new Date();
    sinceDate.setDate(sinceDate.getDate() - (args.days || 7));

    const steps = await this.prisma.visitStep.findMany({
      where: {
        tenantId,
        ...(args.serviceId ? { serviceId: args.serviceId } : {}),
        ...(args.locationId ? { visit: { locationId: args.locationId } } : {}),
        activatedAt: { gte: sinceDate },
        completedAt: { not: null },
      },
      select: {
        name: true,
        activatedAt: true,
        completedAt: true,
      },
    });

    if (steps.length === 0) {
      return {
        lookbackDays: args.days,
        message: 'No completed journey steps recorded in this timeframe.',
        stages: [],
      };
    }

    const stageMap: Record<string, number[]> = {};
    for (const step of steps) {
      if (step.activatedAt && step.completedAt) {
        const durationMins = Math.round(
          (step.completedAt.getTime() - step.activatedAt.getTime()) / 60000,
        );
        if (durationMins >= 0 && durationMins < 1440) {
          if (!stageMap[step.name]) stageMap[step.name] = [];
          stageMap[step.name].push(durationMins);
        }
      }
    }

    const stages = Object.entries(stageMap).map(([name, durations]) => {
      durations.sort((a, b) => a - b);
      const sum = durations.reduce((acc, v) => acc + v, 0);
      const avg = Math.round(sum / durations.length);
      const p90 = durations[Math.floor(durations.length * 0.9)] || avg;
      return {
        stageName: name,
        sampleCount: durations.length,
        avgDurationMins: avg,
        p90DurationMins: p90,
        potentialBottleneck: p90 > 25,
      };
    });

    stages.sort((a, b) => b.p90DurationMins - a.p90DurationMins);

    return {
      lookbackDays: args.days,
      totalCompletedSteps: steps.length,
      stages,
      topBottleneck: stages[0] || null,
    };
  }

  async getConfoundingContext(
    tenantId: string,
    args: z.infer<typeof GetConfoundingContextSchema>,
  ) {
    const targetDate = args.date ? new Date(args.date) : new Date();
    const dayStart = new Date(targetDate);
    dayStart.setHours(0, 0, 0, 0);
    const dayEnd = new Date(targetDate);
    dayEnd.setHours(23, 59, 59, 999);

    const thirtyDaysAgo = new Date();
    thirtyDaysAgo.setDate(thirtyDaysAgo.getDate() - 30);

    const [todayVisits, thirtyDayVisitsCount, activeStaffCount] =
      await Promise.all([
        this.prisma.visit.count({
          where: {
            tenantId,
            ...(args.locationId ? { locationId: args.locationId } : {}),
            createdAt: { gte: dayStart, lte: dayEnd },
          },
        }),
        this.prisma.visit.count({
          where: {
            tenantId,
            ...(args.locationId ? { locationId: args.locationId } : {}),
            createdAt: { gte: thirtyDaysAgo },
          },
        }),
        this.prisma.staff.count({
          where: {
            tenantId,
            status: 'ACTIVE',
            ...(args.locationId ? { locationId: args.locationId } : {}),
          },
        }),
      ]);

    const dailyBaselineAvg = Math.max(1, Math.round(thirtyDayVisitsCount / 30));
    const volumeSurgeFactor = parseFloat(
      (todayVisits / dailyBaselineAvg).toFixed(2),
    );
    const isUnderstaffed = activeStaffCount <= 1;

    let rootCauseSynthesis =
      'Metrics align with standard operational baseline.';
    if (volumeSurgeFactor > 1.3 && isUnderstaffed) {
      rootCauseSynthesis = `Confounding Factor: Demand surge (+${Math.round((volumeSurgeFactor - 1) * 100)}% above 30-day baseline) coincided with constrained staffing (${activeStaffCount} staff active).`;
    } else if (volumeSurgeFactor > 1.3) {
      rootCauseSynthesis = `Confounding Factor: Sudden volume spike (${todayVisits} visits vs ${dailyBaselineAvg} normal daily average).`;
    } else if (isUnderstaffed) {
      rootCauseSynthesis = `Confounding Factor: Reduced staff availability (${activeStaffCount} staff active on duty).`;
    }

    return {
      investigatedMetric: args.metricName,
      targetDate: dayStart.toISOString().split('T')[0],
      todayVisits,
      thirtyDayDailyAvg: dailyBaselineAvg,
      volumeSurgeFactor,
      activeStaffOnDuty: activeStaffCount,
      rootCauseSynthesis,
    };
  }

  async semanticSearchReviews(
    tenantId: string,
    args: z.infer<typeof SemanticSearchReviewsSchema>,
  ) {
    const queryTerm = args.query.trim().slice(0, 200);
    const limit = Math.max(1, Math.min(args.limit || 6, 25));
    const maxRating =
      typeof args.maxRating === 'number'
        ? Math.max(1, Math.min(5, args.maxRating))
        : null;
    const minRating =
      typeof args.minRating === 'number'
        ? Math.max(1, Math.min(5, args.minRating))
        : null;

    // 1. Parameterized Full-Text Search (BM25) over reviews and customer feedback (zero SQL injection)
    try {
      const conditions: Prisma.Sql[] = [
        Prisma.sql`tenant_id = ${tenantId}`,
        Prisma.sql`content_tsv @@ plainto_tsquery('english', ${queryTerm})`,
      ];
      if (maxRating !== null)
        conditions.push(Prisma.sql`rating <= ${maxRating}`);
      if (minRating !== null)
        conditions.push(Prisma.sql`rating >= ${minRating}`);
      const whereClause = Prisma.join(conditions, ' AND ');

      const results = await this.prisma.$queryRaw<
        Array<{
          id: string;
          content: string;
          rating: number | null;
          source_type: string;
          created_at: Date;
          bm25_rank: number;
        }>
      >(Prisma.sql`
        SELECT id, content, rating, source_type, created_at,
               ts_rank_cd(content_tsv, plainto_tsquery('english', ${queryTerm})) AS bm25_rank
        FROM tenant_knowledge_chunks
        WHERE ${whereClause}
        ORDER BY bm25_rank DESC
        LIMIT ${limit};
      `);

      if (Array.isArray(results) && results.length > 0) {
        return {
          matchCount: results.length,
          searchStrategy: 'BM25_FTS',
          results: results.map((r) => ({
            id: r.id,
            rating: r.rating,
            feedback: r.content,
            score: parseFloat(Number(r.bm25_rank ?? 0).toFixed(3)),
            date: r.created_at,
          })),
        };
      }
    } catch {
      // Fallback to table search if knowledge chunks have not been populated yet
    }

    // Direct review fallback from ReviewRequest table
    const directReviews = await this.prisma.reviewRequest.findMany({
      where: {
        tenantId,
        feedback: queryTerm
          ? { contains: queryTerm, mode: 'insensitive' }
          : { not: null },
        ...(maxRating !== null || minRating !== null
          ? {
              rating: {
                ...(maxRating !== null ? { lte: maxRating } : {}),
                ...(minRating !== null ? { gte: minRating } : {}),
              },
            }
          : {}),
      },
      take: limit,
      orderBy: { sentAt: 'desc' },
      select: {
        id: true,
        rating: true,
        feedback: true,
        sentAt: true,
      },
    });

    return {
      matchCount: directReviews.length,
      searchStrategy: 'FALLBACK_REVIEW_STORE',
      results: directReviews.map((r) => ({
        id: r.id,
        rating: r.rating,
        feedback: r.feedback,
        score: 0.8,
        date: r.sentAt,
      })),
    };
  }

  async searchCustomerRecords(
    tenantId: string,
    args: z.infer<typeof SearchCustomerRecordsSchema>,
  ) {
    const limit = Math.max(1, Math.min(args.limit || 10, 50));
    const rawCustomers = await this.prisma.customer.findMany({
      where: {
        tenantId,
        ...(args.query
          ? {
              OR: [
                { name: { contains: args.query, mode: 'insensitive' } },
                { phone: { contains: args.query } },
              ],
            }
          : {}),
      },
      include: {
        visits: {
          take: 3,
          orderBy: { createdAt: 'desc' },
          select: {
            id: true,
            displayId: true,
            currentState: true,
            createdAt: true,
            service: { select: { name: true } },
          },
        },
        _count: { select: { visits: true, appointments: true } },
      },
      take: args.minVisits ? Math.min(limit * 5, 200) : limit,
    });

    const customers = (
      args.minVisits
        ? rawCustomers.filter((c) => c._count.visits >= (args.minVisits || 0))
        : rawCustomers
    ).slice(0, limit);

    return {
      totalFound: customers.length,
      customers: customers.map((c) => ({
        id: c.id,
        name: c.name || 'Anonymous Visitor',
        phone: c.phone
          ? `${c.phone.slice(0, 4)}***${c.phone.slice(-3)}`
          : 'No phone',
        totalVisits: c._count.visits,
        totalAppointments: c._count.appointments,
        recentVisits: c.visits.map((v) => ({
          ticket: v.displayId || v.id.slice(0, 6),
          service: v.service?.name,
          state: v.currentState,
          date: v.createdAt,
        })),
      })),
    };
  }
}
