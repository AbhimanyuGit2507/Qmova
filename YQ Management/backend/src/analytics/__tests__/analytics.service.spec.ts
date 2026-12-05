import { Test, TestingModule } from '@nestjs/testing';
import { AnalyticsService } from '../analytics.service';
import { PrismaService } from '../../prisma/prisma.service';

describe('AnalyticsService', () => {
  let service: AnalyticsService;
  let mockPrisma: any;

  beforeEach(async () => {
    mockPrisma = {
      tenant: {
        findUnique: jest.fn().mockResolvedValue({
          createdAt: new Date('2026-10-01T00:00:00Z'),
        }),
      },
      visit: {
        findMany: jest.fn().mockResolvedValue([]),
        findFirst: jest.fn().mockResolvedValue(null),
      },
      service: {
        findMany: jest.fn().mockResolvedValue([]),
      },
      user: {
        findMany: jest.fn().mockResolvedValue([]),
      },
      staff: {
        findMany: jest.fn().mockResolvedValue([]),
      },
      $queryRaw: jest.fn(),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        AnalyticsService,
        {
          provide: PrismaService,
          useValue: mockPrisma,
        },
      ],
    }).compile();

    service = module.get<AnalyticsService>(AnalyticsService);
  });

  it('should handle BigInt raw values without throwing "Cannot mix BigInt and other types"', async () => {
    // Simulate PrismaPg returning BigInt for PostgreSQL integer aggregates
    mockPrisma.$queryRaw.mockResolvedValue([
      {
        total_visits: 12n,
        total_completed: 7n,
        total_missed: 5n,
        total_cancelled: 1n,
        total_no_show: 4n,
        total_wait_time_secs: 30431.444,
        wait_time_count: 6n,
        sla_violations: 6n,
        total_service_time_secs: 28165.678,
        service_time_count: 7n,
        total_rating: 5n,
        rating_count: 1n,
      },
    ]);

    const result = await service.getDashboardAnalytics(
      'tenant-123',
      '7d',
      'Asia/Calcutta',
    );

    expect(result).toBeDefined();
    expect(result.kpis).toEqual({
      totalVisits: 12,
      totalScheduled: 0,
      // "Served" is the larger of completed, timed waits and timed services.
      totalServed: 7,
      totalCompleted: 7,
      totalCancelled: 1,
      totalNoShow: 4,
      averageWaitTimeMins: 85, // 30431.444s / 6 / 60 = 84.5, rounded
      averageServiceTimeMins: 67,
      dropOffRate: 42,
      csatScore: 5,
      slaViolations: 6,
    });
  });

  it('should safely handle empty query results', async () => {
    mockPrisma.$queryRaw.mockResolvedValue([]);

    const result = await service.getDashboardAnalytics(
      'tenant-123',
      'today',
      'UTC',
    );

    expect(result).toBeDefined();
    expect(result.kpis).toEqual({
      totalVisits: 0,
      totalScheduled: 0,
      totalServed: 0,
      totalCompleted: 0,
      totalCancelled: 0,
      totalNoShow: 0,
      averageWaitTimeMins: 0,
      averageServiceTimeMins: 0,
      dropOffRate: 0,
      csatScore: 0,
      slaViolations: 0,
    });
  });

  it('should correctly format CSV export', async () => {
    mockPrisma.$queryRaw.mockResolvedValue([
      {
        total_visits: 10,
        total_completed: 8,
        total_missed: 2,
        total_cancelled: 1,
        total_no_show: 1,
        total_wait_time_secs: 600,
        wait_time_count: 8,
        sla_violations: 0,
        total_service_time_secs: 1200,
        service_time_count: 8,
        total_rating: 40,
        rating_count: 8,
      },
    ]);

    const csv = await service.exportAnalyticsCSV('tenant-123', 'today', 'UTC');
    expect(csv).toContain('Qmova Analytics Export');
    expect(csv).toContain('Total Visits,10');
    expect(csv).toContain('Total Completed,8');
  });

  it('should handle custom date range and single-day custom queries', async () => {
    mockPrisma.$queryRaw.mockResolvedValue([]);

    // Single-day custom query
    const singleDay = await service.getDashboardAnalytics(
      'tenant-123',
      'custom',
      'Asia/Calcutta',
      '2026-10-24T00:00:00.000Z',
      '2026-10-24T00:00:00.000Z',
    );
    expect(singleDay).toBeDefined();
    // Hourly breakdown for single day (full 24h: 0:00 to 23:00 = 24 hours)
    expect(singleDay.chartData.length).toBe(24);
    expect(singleDay.chartData[0].timeLabel).toBe('0:00');

    // Multi-day custom query (5 days: Oct 20 to Oct 24)
    const multiDay = await service.getDashboardAnalytics(
      'tenant-123',
      'custom',
      'Asia/Calcutta',
      '2026-10-20T00:00:00.000Z',
      '2026-10-24T00:00:00.000Z',
    );
    expect(multiDay).toBeDefined();
    expect(multiDay.chartData.length).toBe(5);
    expect(multiDay.chartData[0].timeLabel).toBe('Oct 20');
    expect(multiDay.chartData[4].timeLabel).toBe('Oct 24');
  });

  it('should support "year" timeframe aggregating into 12 monthly data points', async () => {
    mockPrisma.$queryRaw.mockResolvedValue([]);

    const yearResult = await service.getDashboardAnalytics(
      'tenant-123',
      'year',
      'UTC',
    );

    expect(yearResult).toBeDefined();
    expect(yearResult.chartData.length).toBe(12);
    // Ensure monthly label format like "MMM yyyy"
    expect(yearResult.chartData[0].timeLabel).toMatch(/^[A-Z][a-z]{2} \d{4}$/);
    expect(yearResult.chartData[11].timeLabel).toMatch(/^[A-Z][a-z]{2} \d{4}$/);
  });

  it('should base "all" timeframe range on user account creation date instead of year 2020', async () => {
    mockPrisma.$queryRaw.mockResolvedValue([]);
    // Account created 4 days ago
    const fourDaysAgo = new Date();
    fourDaysAgo.setDate(fourDaysAgo.getDate() - 3);

    mockPrisma.tenant.findUnique.mockResolvedValue({
      createdAt: fourDaysAgo,
    });

    const result = await service.getDashboardAnalytics(
      'tenant-123',
      'all',
      'UTC',
    );

    expect(result).toBeDefined();
    // 4 days total from 3 days ago up to today
    expect(result.chartData.length).toBe(4);
    expect(mockPrisma.tenant.findUnique).toHaveBeenCalledWith({
      where: { id: 'tenant-123' },
      select: { createdAt: true },
    });
  });

  it('should extract and sort customer reviews when visits have ratings', async () => {
    mockPrisma.$queryRaw.mockResolvedValue([]);
    mockPrisma.visit.findMany.mockResolvedValue([
      {
        id: 'visit-1',
        displayId: 'Q001',
        currentState: 'COMPLETED',
        createdAt: new Date('2026-10-20T10:00:00Z'),
        rating: 5,
        feedbackText: 'Loved the service!',
        customer: { name: 'Alice' },
        service: { name: 'VIP Consultation' },
        queue: { name: 'VIP' },
        operatorUser: {
          email: 'staff@example.com',
          personalSettings: { fullName: 'Sarah' },
        },
      },
      {
        id: 'visit-2',
        displayId: 'Q002',
        currentState: 'COMPLETED',
        createdAt: new Date('2026-10-21T10:00:00Z'),
        rating: 4,
        feedbackText: null,
        customer: { name: 'Bob' },
        service: { name: 'General Service' },
        queue: { name: 'Standard' },
        operatorUser: null,
      },
    ]);

    const result = await service.getDashboardAnalytics(
      'tenant-123',
      'all',
      'UTC',
    );
    expect(result.customerReviews).toBeDefined();
    expect(result.customerReviews.length).toBe(2);
    // Most recent first (visit-2 on Oct 21 before visit-1 on Oct 20)
    expect(result.customerReviews[0].id).toBe('visit-2');
    expect(result.customerReviews[0].rating).toBe(4);
    expect(result.customerReviews[1].id).toBe('visit-1');
    expect(result.customerReviews[1].feedbackText).toBe('Loved the service!');
    expect(result.customerReviews[1].operatorName).toBe('Sarah');
  });

  it('should not count unarrived future scheduled bookings as actual visits in volume or KPIs', async () => {
    mockPrisma.$queryRaw.mockResolvedValue([
      {
        total_visits: 0,
        total_scheduled: 1,
        total_completed: 0,
        total_missed: 0,
        total_cancelled: 0,
        total_no_show: 0,
        total_wait_time_secs: 0,
        wait_time_count: 0,
        sla_violations: 0,
        total_service_time_secs: 0,
        service_time_count: 0,
        total_rating: 0,
        rating_count: 0,
      },
    ]);

    const scheduledDateAt14 = new Date();
    scheduledDateAt14.setUTCHours(14, 0, 0, 0);

    mockPrisma.visit.findMany.mockResolvedValue([
      {
        id: 'scheduled-visit-1',
        displayId: 'Q001',
        currentState: 'SCHEDULED',
        scheduledTime: scheduledDateAt14,
        checkInTime: null,
        actualArrival: null,
        serviceStart: null,
        completedAt: null,
        createdAt: new Date(),
        rating: null,
        feedbackText: null,
        customer: { name: 'Future Customer' },
        service: { name: 'Consultation' },
        queue: { name: 'Main' },
        operatorUser: null,
      },
    ]);

    const result = await service.getDashboardAnalytics(
      'tenant-123',
      'today',
      'UTC',
    );

    expect(result.kpis.totalVisits).toBe(0);
    expect(result.kpis.totalScheduled).toBe(1);

    // In hourly chart, hour 14:00 should have volume = 0, actualVisits = 0, but scheduledBookings = 1
    const hour14 = result.chartData.find((d: any) => d.timeLabel === '14:00');
    expect(hour14).toBeDefined();
    expect(hour14!.volume).toBe(0);
    expect(hour14!.actualVisits).toBe(0);
    expect(hour14!.scheduledBookings).toBe(1);
  });

  describe('reading visits in pages', () => {
    const visit = (n: number, rating: number | null = null) => ({
      id: `v-${String(n).padStart(6, '0')}`,
      displayId: `A${n}`,
      currentState: 'COMPLETED',
      source: 'WALK_IN',
      createdAt: new Date(Date.now() - n * 1000),
      scheduledTime: null,
      checkInTime: null,
      actualArrival: null,
      waitingStart: null,
      serviceStart: null,
      serviceEnd: null,
      completedAt: new Date(Date.now() - n * 1000 + 600000),
      operatorId: null,
      assignedStaffId: null,
      rating,
      feedbackText: rating ? 'ok' : null,
      customer: { name: 'C' },
      service: { id: 's1', name: 'Consultation' },
      queue: { id: 'q1', name: 'Main' },
      operatorUser: null,
      staff: null,
      visitSteps: [],
    });

    beforeEach(() => {
      mockPrisma.$queryRaw.mockResolvedValue([{ total_visits: 2003 }]);
    });

    it('keeps asking for the next page, after the last id, until a short page', async () => {
      const first = Array.from({ length: 2000 }, (_, i) => visit(i));
      const second = Array.from({ length: 3 }, (_, i) => visit(2000 + i));
      mockPrisma.visit.findMany
        .mockResolvedValueOnce(first)
        .mockResolvedValueOnce(second);

      const result = await service.getDashboardAnalytics(
        'tenant-123',
        'today',
        'UTC',
      );

      expect(mockPrisma.visit.findMany).toHaveBeenCalledTimes(2);
      const secondCall = mockPrisma.visit.findMany.mock.calls[1][0];
      expect(secondCall.cursor).toEqual({ id: 'v-001999' });
      expect(secondCall.skip).toBe(1);
      expect(secondCall.orderBy).toEqual({ id: 'asc' });
      // Every visit from both pages is counted exactly once in the chart.
      const volume = result.chartData.reduce(
        (sum: number, d: any) => sum + d.volume,
        0,
      );
      expect(volume).toBe(2003);
    });

    it('returns the 500 most recent reviews unless a different limit is given', async () => {
      const rated = Array.from({ length: 600 }, (_, i) => visit(i, 5));
      mockPrisma.visit.findMany.mockResolvedValue(rated);

      const capped = await service.getDashboardAnalytics(
        'tenant-123',
        'today',
        'UTC',
      );
      expect(capped.customerReviews).toHaveLength(500);
      // Newest first.
      expect(capped.customerReviews[0].id).toBe('v-000000');

      const all = await service.getDashboardAnalytics(
        'tenant-123',
        'today',
        'UTC',
        undefined,
        undefined,
        undefined,
        Infinity,
      );
      expect(all.customerReviews).toHaveLength(600);
    });
  });
});
