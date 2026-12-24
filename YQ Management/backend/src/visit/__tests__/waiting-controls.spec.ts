import { Test } from '@nestjs/testing';
import { EventEmitter2 } from '@nestjs/event-emitter';
import {
  BadRequestException,
  ConflictException,
  NotFoundException,
} from '@nestjs/common';
import { VisitPublicService } from '../visit-public.service';
import { RedisService } from '../../redis/redis.service';
import { PrismaService } from '../../prisma/prisma.service';
import { ServiceService } from '../../service/service.service';
import { claimSlot } from '../../booking/slot-capacity';

jest.mock('../../booking/slot-capacity', () => ({
  claimSlot: jest.fn().mockResolvedValue(undefined),
}));

describe('VisitPublicService waiting controls', () => {
  let service: VisitPublicService;
  let prisma: any;
  let slots: any;
  const future = new Date(Date.now() + 3 * 3600_000).toISOString();

  beforeEach(async () => {
    (claimSlot as jest.Mock).mockClear();
    slots = {
      getAvailableSlots: jest
        .fn()
        .mockImplementation(async () => [{ time: future, available: true }]),
    };
    prisma = {
      queue: { findUnique: jest.fn().mockResolvedValue(null) },
      location: { findMany: jest.fn().mockResolvedValue([]) },
      visit: {
        findFirst: jest.fn(),
        // Today's ticket numbers: asked for when a booking falls on another day.
        findMany: jest.fn().mockResolvedValue([]),
        update: jest.fn().mockResolvedValue({}),
        updateMany: jest.fn().mockResolvedValue({ count: 1 }),
      },
      outboxEvent: { create: jest.fn().mockResolvedValue({}) },
      $transaction: jest.fn(async (cb: any) => cb(prisma)),
    };
    const module = await Test.createTestingModule({
      providers: [
        VisitPublicService,
        {
          provide: RedisService,
          useValue: { client: { incr: async () => 4 } },
        },
        { provide: PrismaService, useValue: prisma },
        { provide: EventEmitter2, useValue: { emit: jest.fn() } },
        { provide: ServiceService, useValue: slots },
      ],
    }).compile();
    service = module.get(VisitPublicService);
  });

  describe('markRunningLatePublic', () => {
    const waiting = {
      id: 'v1',
      tenantId: 't1',
      queueId: 'q1',
      createdAt: new Date(),
      currentState: 'SCHEDULED',
      metadata: { keep: true },
    };

    it('stores runningLate in metadata without changing state and notifies the desk', async () => {
      prisma.visit.findFirst.mockResolvedValueOnce(waiting);
      const res = await service.markRunningLatePublic('tok', 10);

      expect(res.runningLate.minutes).toBe(10);
      const data = prisma.visit.update.mock.calls[0][0].data;
      expect(data.currentState).toBeUndefined();
      expect(data.metadata).toMatchObject({
        keep: true,
        runningLate: { minutes: 10 },
      });
      expect(prisma.outboxEvent.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({ type: 'VISIT_UPDATED' }),
        }),
      );
    });

    it('rejects minutes outside 5/10/15/30', async () => {
      await expect(service.markRunningLatePublic('tok', 45)).rejects.toThrow(
        BadRequestException,
      );
      expect(prisma.visit.findFirst).not.toHaveBeenCalled();
    });

    it('rejects visits already being served or closed', async () => {
      prisma.visit.findFirst.mockResolvedValueOnce({
        ...waiting,
        currentState: 'IN_SERVICE',
      });
      await expect(service.markRunningLatePublic('tok', 5)).rejects.toThrow(
        BadRequestException,
      );
      expect(prisma.visit.update).not.toHaveBeenCalled();
    });

    it('404s an unknown token', async () => {
      prisma.visit.findFirst.mockResolvedValue(null);
      await expect(service.markRunningLatePublic('nope', 5)).rejects.toThrow(
        NotFoundException,
      );
    });
  });

  describe('convertToBookingPublic', () => {
    const walkIn = {
      id: 'v1',
      tenantId: 't1',
      queueId: 'q1',
      createdAt: new Date(),
      accessToken: 'tok',
      currentState: 'WAITING',
      scheduledTime: null,
      assignedStaffId: null,
      metadata: {},
      service: {
        id: 's1',
        expectedDuration: 30,
        allowAppointments: true,
        requireManualCheckIn: false,
      },
    };

    it('claims the slot and turns the walk-in into a scheduled visit in one transaction', async () => {
      prisma.visit.findFirst.mockResolvedValueOnce(walkIn);
      const res = await service.convertToBookingPublic('tok', future);

      expect(res.currentState).toBe('SCHEDULED');
      expect(prisma.$transaction).toHaveBeenCalledTimes(1);
      expect(claimSlot).toHaveBeenCalledWith(
        prisma,
        walkIn.service,
        new Date(future),
        expect.objectContaining({ end: expect.any(Date) }),
      );
      const call = prisma.visit.updateMany.mock.calls[0][0];
      expect(call.where).toEqual({ id: 'v1', currentState: 'WAITING' });
      expect(call.data).toMatchObject({
        currentState: 'SCHEDULED',
        scheduledTime: new Date(future),
        priority: 10,
      });
      // The pass link must keep working: the access token is never rotated.
      expect(call.data.accessToken).toBeUndefined();
    });

    it('rejects a time the service does not offer (hours, grid, booking window)', async () => {
      prisma.visit.findFirst.mockResolvedValueOnce(walkIn);
      slots.getAvailableSlots.mockResolvedValueOnce([
        {
          time: new Date(Date.now() + 7200_000).toISOString(),
          available: true,
        },
      ]);
      await expect(
        service.convertToBookingPublic('tok', future),
      ).rejects.toThrow(BadRequestException);
      expect(claimSlot).not.toHaveBeenCalled();
    });

    it('rejects an offered but full slot', async () => {
      prisma.visit.findFirst.mockResolvedValueOnce(walkIn);
      slots.getAvailableSlots.mockResolvedValueOnce([
        { time: future, available: false },
      ]);
      await expect(
        service.convertToBookingPublic('tok', future),
      ).rejects.toThrow(BadRequestException);
      expect(claimSlot).not.toHaveBeenCalled();
    });

    it('uses CREATED when the service needs manual check-in', async () => {
      prisma.visit.findFirst.mockResolvedValueOnce({
        ...walkIn,
        service: { ...walkIn.service, requireManualCheckIn: true },
      });
      const res = await service.convertToBookingPublic('tok', future);
      expect(res.currentState).toBe('CREATED');
    });

    it('conflicts when the desk called the customer meanwhile', async () => {
      prisma.visit.findFirst.mockResolvedValueOnce(walkIn);
      prisma.visit.updateMany.mockResolvedValueOnce({ count: 0 });
      await expect(
        service.convertToBookingPublic('tok', future),
      ).rejects.toThrow(ConflictException);
      expect(prisma.outboxEvent.create).not.toHaveBeenCalled();
    });

    it('rejects visits that are not waiting walk-ins', async () => {
      prisma.visit.findFirst.mockResolvedValueOnce({
        ...walkIn,
        scheduledTime: new Date(future),
      });
      await expect(
        service.convertToBookingPublic('tok', future),
      ).rejects.toThrow(BadRequestException);
      expect(claimSlot).not.toHaveBeenCalled();
    });

    it('rejects services without online bookings and past times', async () => {
      prisma.visit.findFirst.mockResolvedValueOnce({
        ...walkIn,
        service: { ...walkIn.service, allowAppointments: false },
      });
      await expect(
        service.convertToBookingPublic('tok', future),
      ).rejects.toThrow(BadRequestException);

      prisma.visit.findFirst.mockResolvedValueOnce(walkIn);
      await expect(
        service.convertToBookingPublic('tok', '2000-01-01T00:00:00Z'),
      ).rejects.toThrow(BadRequestException);
      expect(claimSlot).not.toHaveBeenCalled();
    });
  });
});
