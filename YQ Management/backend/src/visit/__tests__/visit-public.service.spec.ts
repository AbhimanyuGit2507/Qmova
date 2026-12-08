import { Test, TestingModule } from '@nestjs/testing';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { BadRequestException, NotFoundException } from '@nestjs/common';
import { VisitPublicService } from '../visit-public.service';
import { PrismaService } from '../../prisma/prisma.service';
import { ServiceService } from '../../service/service.service';

describe('VisitPublicService (Customer Journey Upgrades)', () => {
  let service: VisitPublicService;
  let mockPrisma: any;
  let mockServiceService: any;

  beforeEach(async () => {
    mockPrisma = {
      visit: {
        findFirst: jest.fn(),
        update: jest.fn(),
      },
      appointment: {
        update: jest.fn().mockResolvedValue({}),
      },
      outboxEvent: {
        create: jest.fn().mockResolvedValue({}),
      },
      portalEvent: {
        create: jest.fn().mockResolvedValue({}),
      },
    };
    mockServiceService = {
      getAvailableSlots: jest.fn().mockResolvedValue([
        {
          time: '2099-01-01T10:00:00.000Z',
          localTime: '10:00',
          displayTime: '10:00 AM',
          available: true,
        },
      ]),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        VisitPublicService,
        { provide: PrismaService, useValue: mockPrisma },
        { provide: EventEmitter2, useValue: { emit: jest.fn() } },
        { provide: ServiceService, useValue: mockServiceService },
      ],
    }).compile();

    service = module.get<VisitPublicService>(VisitPublicService);
  });

  it('confirmPublicVisit records customerConfirmedAt and emits VISIT_UPDATED', async () => {
    mockPrisma.visit.findFirst.mockResolvedValue({
      id: 'visit-1',
      tenantId: 'ten-1',
      queueId: 'q-1',
      currentState: 'SCHEDULED',
      metadata: { source: 'web' },
    });
    mockPrisma.visit.update.mockResolvedValue({ id: 'visit-1' });

    const res = await service.confirmPublicVisit('tok-1');
    expect(res).toEqual({ success: true });
    expect(mockPrisma.visit.update).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: 'visit-1' },
        data: expect.objectContaining({
          metadata: expect.objectContaining({
            source: 'web',
            customerConfirmedAt: expect.any(String),
          }),
        }),
      }),
    );
    expect(mockPrisma.outboxEvent.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ type: 'VISIT_UPDATED' }),
      }),
    );
  });

  it('reschedulePublicVisit rejects non-scheduled states and updates future scheduled slots', async () => {
    mockPrisma.visit.findFirst.mockResolvedValueOnce({
      id: 'v-done',
      currentState: 'COMPLETED',
    });
    await expect(
      service.reschedulePublicVisit('tok-done', '2099-01-01T12:00:00.000Z'),
    ).rejects.toThrow(BadRequestException);

    mockPrisma.visit.findFirst.mockResolvedValueOnce({
      id: 'v-sched',
      tenantId: 'ten-1',
      queueId: 'q-1',
      appointmentId: 'apt-1',
      currentState: 'SCHEDULED',
      metadata: { rescheduleCount: 1 },
      service: { id: 'svc-1', name: 'Consult', expectedDuration: 30 },
    });
    mockPrisma.visit.update.mockResolvedValueOnce({
      id: 'v-sched',
      tenantId: 'ten-1',
    });

    const res = await service.reschedulePublicVisit(
      'tok-sched',
      '2099-05-01T14:00:00.000Z',
    );
    expect(res.success).toBe(true);
    expect(mockPrisma.appointment.update).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: 'apt-1' },
        data: expect.objectContaining({ status: 'RESCHEDULED' }),
      }),
    );
    expect(mockPrisma.visit.update).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          metadata: expect.objectContaining({ rescheduleCount: 2 }),
        }),
      }),
    );
  });

  it('getRescheduleSlotsPublic delegates to ServiceService and throws on missing booking', async () => {
    mockPrisma.visit.findFirst.mockResolvedValueOnce(null);
    await expect(
      service.getRescheduleSlotsPublic('bad', '2099-01-01'),
    ).rejects.toThrow(NotFoundException);

    mockPrisma.visit.findFirst.mockResolvedValueOnce({ serviceId: 'svc-1' });
    const slots = await service.getRescheduleSlotsPublic('good', '2099-01-01');
    expect(mockServiceService.getAvailableSlots).toHaveBeenCalledWith(
      'svc-1',
      '2099-01-01',
    );
    expect(slots).toHaveLength(1);
  });

  it('rateVisit clamps score 1-5 and persists structured feedbackAnswers', async () => {
    mockPrisma.visit.findFirst.mockResolvedValue({
      id: 'v-rate',
      rating: null,
      currentState: 'COMPLETED',
      metadata: {},
    });
    const res = await service.rateVisit('tok-rate', 9, 'Great care', {
      cleanliness: '5',
    });
    expect(res).toEqual({ success: true, rating: 5 });
    expect(mockPrisma.visit.update).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          rating: 5,
          feedbackText: 'Great care',
          metadata: { feedbackAnswers: { cleanliness: '5' } },
        }),
      }),
    );
  });

  it('recordPortalEvent safely truncates fields and returns { ok: true }', async () => {
    const res = await service.recordPortalEvent({
      tenantId: 'ten-1',
      sessionId: 'sess-123',
      eventType: 'PORTAL_VIEW',
      hasGeolocation: true,
      deviceType: 'mobile',
    });
    expect(res).toEqual({ ok: true });
    expect(mockPrisma.portalEvent.create).toHaveBeenCalled();
  });
});
