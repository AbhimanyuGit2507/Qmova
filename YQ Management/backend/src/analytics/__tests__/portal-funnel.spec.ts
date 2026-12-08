import { Test, TestingModule } from '@nestjs/testing';
import { AnalyticsService } from '../analytics.service';
import { PrismaService } from '../../prisma/prisma.service';

describe('AnalyticsService.getPortalFunnelMetrics', () => {
  let service: AnalyticsService;
  let mockPrisma: any;

  beforeEach(async () => {
    mockPrisma = {
      portalEvent: {
        findMany: jest.fn(),
      },
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        AnalyticsService,
        { provide: PrismaService, useValue: mockPrisma },
      ],
    }).compile();

    service = module.get<AnalyticsService>(AnalyticsService);
  });

  it('deduplicates funnel steps per sessionId and computes conversion & geo adoption rates', async () => {
    mockPrisma.portalEvent.findMany.mockResolvedValue([
      {
        sessionId: 's1',
        eventType: 'PORTAL_VIEW',
        hasGeolocation: true,
        deviceType: 'mobile',
        locationId: 'loc1',
      },
      {
        sessionId: 's1',
        eventType: 'PORTAL_VIEW',
        hasGeolocation: true,
        deviceType: 'mobile',
        locationId: 'loc1',
      },
      {
        sessionId: 's1',
        eventType: 'LOCATION_SELECTED',
        hasGeolocation: true,
        deviceType: 'mobile',
        locationId: 'loc1',
      },
      {
        sessionId: 's1',
        eventType: 'SERVICE_SELECTED',
        hasGeolocation: true,
        deviceType: 'mobile',
        locationId: 'loc1',
      },
      {
        sessionId: 's1',
        eventType: 'OTP_REQUESTED',
        hasGeolocation: true,
        deviceType: 'mobile',
        locationId: 'loc1',
      },
      {
        sessionId: 's1',
        eventType: 'BOOKING_COMPLETED',
        hasGeolocation: true,
        deviceType: 'mobile',
        locationId: 'loc1',
      },
      {
        sessionId: 's2',
        eventType: 'PORTAL_VIEW',
        hasGeolocation: false,
        deviceType: 'desktop',
        locationId: 'loc1',
      },
      {
        sessionId: 's2',
        eventType: 'CHECKIN_CONFIRMED',
        hasGeolocation: false,
        deviceType: 'desktop',
        locationId: 'loc1',
      },
    ]);

    const metrics = await service.getPortalFunnelMetrics('ten-1', 30);

    expect(metrics.windowDays).toBe(30);
    expect(metrics.totalEvents).toBe(8);
    expect(metrics.steps).toEqual({
      views: 2,
      locations: 1,
      services: 1,
      otpRequested: 1,
      completed: 1,
      checkins: 1,
    });
    expect(metrics.conversionRatePct).toBe(50);
    expect(metrics.geolocationSessions).toBe(1);
    expect(metrics.geolocationSharePct).toBe(50);
    expect(metrics.devices).toEqual({ mobile: 6, desktop: 2 });
  });
});
