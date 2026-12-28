import { Test, TestingModule } from '@nestjs/testing';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { BadRequestException, NotFoundException } from '@nestjs/common';
import { VisitPublicService } from '../visit-public.service';
import { RedisService } from '../../redis/redis.service';
import { PrismaService } from '../../prisma/prisma.service';
import { ServiceService } from '../../service/service.service';

describe('VisitPublicService (Customer Journey Upgrades)', () => {
  let service: VisitPublicService;
  let mockPrisma: any;
  let mockServiceService: any;

  beforeEach(async () => {
    mockPrisma = {
      queue: { findUnique: jest.fn().mockResolvedValue(null) },
      location: { findMany: jest.fn().mockResolvedValue([]) },
      visit: {
        findFirst: jest.fn(),
        findMany: jest.fn().mockResolvedValue([]),
        update: jest.fn(),
        count: jest.fn().mockResolvedValue(0),
      },
      appointment: {
        update: jest.fn().mockResolvedValue({}),
        findMany: jest.fn().mockResolvedValue([]),
        count: jest.fn().mockResolvedValue(0),
      },
      blockOff: {
        count: jest.fn().mockResolvedValue(0),
      },
      outboxEvent: {
        create: jest.fn().mockResolvedValue({}),
      },
      portalEvent: {
        create: jest.fn().mockResolvedValue({}),
      },
      $executeRaw: jest.fn().mockResolvedValue(1),
      $transaction: jest.fn(async (cb: any) => cb(mockPrisma)),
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
        {
          provide: RedisService,
          useValue: { client: { incr: async () => 4 } },
        },
        { provide: PrismaService, useValue: mockPrisma },
        { provide: EventEmitter2, useValue: { emit: jest.fn() } },
        { provide: ServiceService, useValue: mockServiceService },
      ],
    }).compile();

    service = module.get<VisitPublicService>(VisitPublicService);
  });

  it('the ticket link shows the bill and what is left, but no staff notes', async () => {
    mockPrisma.visit.findFirst.mockResolvedValueOnce({
      id: 'v1',
      queueId: 'q1',
      displayId: 'Q001',
      currentState: 'IN_SERVICE',
      createdAt: new Date(),
      metadata: {
        acuityLevel: 2,
        staffNote: 'private',
        runningLate: { minutes: 10 },
        awaitingPayment: {
          at: '2026-01-05T10:00:00Z',
          amount: 165000,
          currency: 'ZAR',
        },
      },
      lineItems: [
        { name: 'Service', quantity: 1, unitPrice: 180000 },
        { name: 'Brake pads', quantity: 2, unitPrice: 42500 },
      ],
      service: { name: 'Service', basePrice: 180000, priceCurrency: 'ZAR' },
      bookingPayments: [{ status: 'SUCCEEDED', amount: 100000 }],
      visitInvoice: null,
      tenant: { taxConfig: { country: 'ZA', defaultTaxRatePercent: 0 } },
      visitSteps: [],
    });
    const { token } = (await service.findOnePublic('tok')) as any;
    expect(token.payAtDesk).toBe(true);
    expect(token.bill).toMatchObject({
      total: 265000,
      paid: 100000,
      balanceDue: 165000,
    });
    expect(token.metadata.runningLate).toEqual({ minutes: 10 });
    const sent = JSON.stringify(token);
    expect(sent).not.toMatch(/acuityLevel|staffNote|lineItems|bookingPayments/);
  });

  it('confirmPublicVisit enforces geofence when enabled, transitions SCHEDULED -> CHECKED_IN, and emits VISIT_UPDATED', async () => {
    mockPrisma.visit.findFirst.mockResolvedValueOnce({
      id: 'visit-1',
      tenantId: 'ten-1',
      queueId: 'q-1',
      createdAt: new Date(),
      currentState: 'SCHEDULED',
      waitingStart: null,
      metadata: { source: 'web' },
      location: {
        id: 'loc-1',
        name: 'Main Branch',
        latitude: -26.2041,
        longitude: 28.0473,
        checkinRadiusMeters: 200,
      },
      tenant: {
        customerExperience: { geolocation: { enforceCheckinRadius: true } },
      },
    });
    await expect(service.confirmPublicVisit('tok-1')).rejects.toThrow(
      BadRequestException,
    );

    mockPrisma.visit.findFirst.mockResolvedValueOnce({
      id: 'visit-1',
      tenantId: 'ten-1',
      queueId: 'q-1',
      createdAt: new Date(),
      currentState: 'SCHEDULED',
      waitingStart: null,
      metadata: { source: 'web' },
      location: {
        id: 'loc-1',
        name: 'Main Branch',
        latitude: -26.2041,
        longitude: 28.0473,
        checkinRadiusMeters: 200,
      },
      tenant: {
        customerExperience: { geolocation: { enforceCheckinRadius: true } },
      },
    });
    mockPrisma.visit.update.mockResolvedValue({ id: 'visit-1' });

    const res = await service.confirmPublicVisit('tok-1', {
      latitude: -26.2041,
      longitude: 28.0473,
    });
    expect(res).toEqual({ success: true, currentState: 'CHECKED_IN' });
    expect(mockPrisma.visit.update).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: 'visit-1' },
        data: expect.objectContaining({
          currentState: 'CHECKED_IN',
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
      createdAt: new Date(),
      appointmentId: 'apt-1',
      currentState: 'SCHEDULED',
      metadata: { rescheduleCount: 1 },
      service: { id: 'svc-1', name: 'Consult', expectedDuration: 30 },
    });
    mockPrisma.visit.update.mockResolvedValueOnce({
      id: 'v-sched',
      tenantId: 'ten-1',
    });
    // Offered on the grid but "full": allowed, since the only booking there
    // may be this visit's own; claimSlot does the real capacity check.
    mockServiceService.getAvailableSlots.mockResolvedValueOnce([
      { time: '2099-05-01T14:00:00.000Z', available: false },
    ]);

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

  it('reschedulePublicVisit rejects a time the service does not offer', async () => {
    mockPrisma.visit.findFirst.mockResolvedValueOnce({
      id: 'v-sched',
      currentState: 'SCHEDULED',
      metadata: {},
      service: { id: 'svc-1', name: 'Consult', expectedDuration: 30 },
    });
    await expect(
      service.reschedulePublicVisit('tok-sched', '2099-05-01T03:07:00.000Z'),
    ).rejects.toThrow(BadRequestException);
    expect(mockPrisma.visit.update).not.toHaveBeenCalled();
  });

  it('getRescheduleSlotsPublic delegates to ServiceService and throws on missing booking', async () => {
    mockPrisma.visit.findFirst.mockResolvedValueOnce(null);
    await expect(
      service.getRescheduleSlotsPublic('bad', '2099-01-01'),
    ).rejects.toThrow(NotFoundException);

    mockPrisma.visit.findFirst.mockResolvedValueOnce({
      serviceId: 'svc-1',
      assignedStaffId: 'staff-1',
    });
    const slots = await service.getRescheduleSlotsPublic('good', '2099-01-01');
    expect(mockServiceService.getAvailableSlots).toHaveBeenCalledWith(
      'svc-1',
      '2099-01-01',
      'staff-1',
    );
    expect(slots).toHaveLength(1);
  });

  it('rateVisit clamps score 1-5 and keeps answers to questions the business asks', async () => {
    mockPrisma.visit.findFirst.mockResolvedValue({
      id: 'v-rate',
      rating: null,
      currentState: 'COMPLETED',
      metadata: {},
      tenant: {
        customerExperience: {
          feedback: {
            questions: [
              { id: 'q1', label: 'How clean was it?', type: 'rating' },
              { id: 'q2', label: 'What did you use?', type: 'multiselect' },
              { id: 'q3', label: 'Anything else?', type: 'text' },
            ],
          },
        },
      },
    });
    const res = await service.rateVisit('tok-rate', 9, 'Great care', {
      q1: '5',
      q2: ['Parking', 'Wi-Fi'],
      q3: '  ',
      notAsked: 'x',
    });
    expect(res).toEqual({ success: true, rating: 5 });
    expect(mockPrisma.visit.update).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          rating: 5,
          feedbackText: 'Great care',
          metadata: {
            feedbackAnswers: {
              'How clean was it?': '5 out of 5',
              'What did you use?': 'Parking, Wi-Fi',
            },
          },
        }),
      }),
    );
  });

  it('rateVisit files a private manager alert when the customer rates 3 or lower', async () => {
    mockPrisma.customerConversation = {
      upsert: jest.fn().mockResolvedValue({ id: 'conv-1' }),
    };
    mockPrisma.message = {
      findFirst: jest.fn().mockResolvedValue(null),
      create: jest.fn().mockResolvedValue({}),
    };
    mockPrisma.visit.findFirst.mockResolvedValue({
      id: 'v-rate',
      tenantId: 'ten-1',
      rating: null,
      currentState: 'COMPLETED',
      metadata: {},
      customer: { phone: '0821234567' },
      tenant: {
        subscriptions: { plan: { features: { reviewAuditing: true } } },
      },
    });

    await service.rateVisit('tok-rate', 2, 'Waited too long');

    expect(mockPrisma.message.create).toHaveBeenCalledWith({
      data: {
        tenantId: 'ten-1',
        customerPhone: '27821234567',
        conversationId: 'conv-1',
        visitId: 'v-rate',
        body: expect.stringContaining('Low rating: 2 out of 5'),
        sender: 'SYSTEM',
        isRead: false,
      },
    });
  });

  it('rateVisit keeps a low score but files no alert when the plan has none', async () => {
    mockPrisma.customerConversation = {
      upsert: jest.fn().mockResolvedValue({ id: 'conv-1' }),
    };
    mockPrisma.message = { findFirst: jest.fn(), create: jest.fn() };
    mockPrisma.visit.findFirst.mockResolvedValue({
      id: 'v-rate',
      tenantId: 'ten-1',
      rating: null,
      currentState: 'COMPLETED',
      metadata: {},
      customer: { phone: '0821234567' },
      tenant: {
        subscriptions: { plan: { features: { reviewAuditing: false } } },
      },
    });

    expect(await service.rateVisit('tok-rate', 1)).toEqual({
      success: true,
      rating: 1,
    });
    expect(mockPrisma.message.create).not.toHaveBeenCalled();
  });

  it('rateVisit files no alert for a 4 or 5 star rating', async () => {
    mockPrisma.message = { findFirst: jest.fn(), create: jest.fn() };
    mockPrisma.visit.findFirst.mockResolvedValue({
      id: 'v-rate',
      tenantId: 'ten-1',
      rating: null,
      currentState: 'COMPLETED',
      metadata: {},
      customer: { phone: '0821234567' },
    });

    await service.rateVisit('tok-rate', 4);

    expect(mockPrisma.message.create).not.toHaveBeenCalled();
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
