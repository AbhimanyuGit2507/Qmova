import { Test, TestingModule } from '@nestjs/testing';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { VisitService } from '../visit.service';
import { VisitQueryService } from '../visit-query.service';
import { VisitPublicService } from '../visit-public.service';
import { VisitClinicalService } from '../visit-clinical.service';
import { VisitIntakeService } from '../visit-intake.service';
import { VisitLifecycleService } from '../visit-lifecycle.service';
import { PrismaService } from '../../prisma/prisma.service';
import { WhatsappService } from '../../whatsapp/whatsapp.service';
import { RedisService } from '../../redis/redis.service';
import { SubscriptionService } from '../../subscription/subscription.service';
import { AppointmentService } from '../../appointment/appointment.service';
import { CommunicationService } from '../../communication/communication.service';
import { ServiceService } from '../../service/service.service';
import { BlockOffService } from '../../block-off/block-off.service';
import { VisitStepService } from '../../visit-step/visit-step.service';

describe('VisitService - Temporal Booking & Queue Hygiene Engine', () => {
  let service: VisitService;
  let prisma: any;

  const mockPrismaService: any = {
    visit: {
      findMany: jest.fn(),
      findFirst: jest.fn(),
      updateMany: jest.fn(),
      update: jest.fn(),
      create: jest.fn(),
      count: jest.fn().mockResolvedValue(0),
    },
    appointment: {
      findMany: jest.fn(),
      updateMany: jest.fn(),
      update: jest.fn(),
    },
    outboxEvent: {
      create: jest.fn(),
      createMany: jest.fn(),
    },
    user: {
      findUnique: jest.fn(),
    },
  };
  mockPrismaService.$transaction = jest.fn(
    async (cb: (tx: any) => Promise<any>) => cb(mockPrismaService),
  );

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        VisitService,
        VisitQueryService,
        VisitPublicService,
        VisitClinicalService,
        VisitIntakeService,
        VisitLifecycleService,
        { provide: PrismaService, useValue: mockPrismaService },
        { provide: EventEmitter2, useValue: new EventEmitter2() },
        { provide: WhatsappService, useValue: {} },
        { provide: RedisService, useValue: {} },
        { provide: SubscriptionService, useValue: {} },
        { provide: AppointmentService, useValue: {} },
        { provide: CommunicationService, useValue: {} },
        { provide: ServiceService, useValue: {} },
        { provide: BlockOffService, useValue: {} },
        { provide: VisitStepService, useValue: {} },
      ],
    }).compile();

    service = module.get<VisitService>(VisitService);
    prisma = module.get(PrismaService);
  });

  afterEach(() => {
    jest.clearAllMocks();
  });

  // Day-rollover and overdue sweeps are scheduled jobs (VisitCron), not
  // side effects of reading the visit list.

  describe('findAll (scope = today)', () => {
    it('reads without writing and binds active visit states to today window', async () => {
      prisma.visit.findMany.mockResolvedValue([]);

      await service.findAll(
        { tenantId: 'tenant-1', role: 'ADMIN' },
        'today',
        'loc-1',
        undefined,
        'UTC',
      );

      expect(prisma.visit.updateMany).not.toHaveBeenCalled();
      expect(prisma.visit.update).not.toHaveBeenCalled();
      expect(prisma.visit.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({
            tenantId: 'tenant-1',
            locationId: 'loc-1',
            OR: expect.arrayContaining([
              expect.objectContaining({
                currentState: {
                  in: [
                    'WAITING',
                    'IN_SERVICE',
                    'CALLED',
                    'CHECKED_IN',
                    'ON_HOLD',
                  ],
                },
                OR: expect.any(Array),
              }),
            ]),
            NOT: expect.objectContaining({
              AND: expect.arrayContaining([
                { currentState: { in: ['SCHEDULED', 'CREATED'] } },
                expect.objectContaining({ scheduledTime: expect.any(Object) }),
              ]),
            }),
          }),
        }),
      );
    });
  });

  describe('validateToken temporal date boundaries', () => {
    it('should reject an appointment scheduled for a past date', async () => {
      const pastDate = new Date(Date.now() - 48 * 60 * 60 * 1000); // 2 days ago
      prisma.visit.findFirst.mockResolvedValue({
        id: 'visit-past',
        currentState: 'WAITING',
        scheduledTime: pastDate,
        createdAt: pastDate,
        checkInTime: null,
        queue: { location: { timezone: 'UTC' } },
        customer: { name: 'Past Customer' },
        service: { name: 'Consultation' },
        visitSteps: [],
      });

      const result = await service.validateToken('visit-past', 'tenant-1');

      expect(result.valid).toBe(false);
      expect((result as any).isPast).toBe(true);
      expect(result.reason).toContain('past date');
    });

    it('should reject future appointments without allowEarlyCheckIn override', async () => {
      const futureDate = new Date(Date.now() + 48 * 60 * 60 * 1000); // 2 days from now
      prisma.visit.findFirst.mockResolvedValue({
        id: 'visit-future',
        currentState: 'CREATED',
        scheduledTime: futureDate,
        createdAt: new Date(),
        checkInTime: null,
        queue: { location: { timezone: 'UTC' } },
        customer: { name: 'Future Customer' },
        service: { name: 'Consultation' },
        visitSteps: [],
      });

      const result = await service.validateToken('visit-future', 'tenant-1');

      expect(result.valid).toBe(false);
      expect((result as any).isFuture).toBe(true);
      expect((result as any).canOverride).toBe(true);
      expect(result.reason).toContain('future date');
    });

    it('should allow future appointments when allowEarlyCheckIn is true', async () => {
      const futureDate = new Date(Date.now() + 48 * 60 * 60 * 1000);
      prisma.visit.findFirst.mockResolvedValue({
        id: 'visit-future-allowed',
        currentState: 'CREATED',
        scheduledTime: futureDate,
        createdAt: new Date(),
        checkInTime: null,
        queue: { location: { timezone: 'UTC' } },
        customer: { name: 'Future Customer' },
        service: { name: 'Consultation' },
        visitSteps: [],
      });

      const result = await service.validateToken(
        'visit-future-allowed',
        'tenant-1',
        undefined,
        {
          allowEarlyCheckIn: true,
        },
      );

      expect(result.valid).toBe(true);
      expect(result.customerName).toBe('Future Customer');
    });

    it('should reject stale walk-in tickets issued on previous days', async () => {
      const oldDate = new Date(Date.now() - 72 * 60 * 60 * 1000);
      prisma.visit.findFirst.mockResolvedValue({
        id: 'visit-stale-walkin',
        currentState: 'WAITING',
        scheduledTime: null,
        createdAt: oldDate,
        checkInTime: null,
        queue: { location: { timezone: 'UTC' } },
        customer: { name: 'Stale Walkin Customer' },
        service: { name: 'General Support' },
        visitSteps: [],
      });

      const result = await service.validateToken(
        'visit-stale-walkin',
        'tenant-1',
      );

      expect(result.valid).toBe(false);
      expect((result as any).isPast).toBe(true);
      expect(result.reason).toContain('previous date');
    });
  });
});
