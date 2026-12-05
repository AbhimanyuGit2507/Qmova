import { Test, TestingModule } from '@nestjs/testing';
import { AppointmentService } from '../appointment.service';
import { RedisService } from '../../redis/redis.service';
import { PrismaService } from '../../prisma/prisma.service';
import { ConflictException } from '@nestjs/common';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { RealtimeBus } from '../../events/realtime.bus';
import { DomainEvents } from '../../events/domain-events';

describe('AppointmentService', () => {
  let service: AppointmentService;
  let prisma: PrismaService;

  const owned = () => jest.fn().mockResolvedValue({ id: 'owned' });
  const mockPrismaService: any = {
    appointment: {
      create: jest.fn(),
      findFirst: jest.fn(),
      findMany: jest.fn(),
      update: jest.fn(),
      delete: jest.fn(),
      count: jest.fn().mockResolvedValue(0),
    },
    tenant: {
      findUnique: jest.fn(),
    },
    customer: { findFirst: owned() },
    location: { findFirst: owned() },
    service: {
      findFirst: owned(),
      findUnique: jest
        .fn()
        .mockResolvedValue({ id: 's1', name: 'Consult', concurrentSlots: 1 }),
    },
    staff: { findFirst: owned() },
    resource: { findFirst: owned() },
    visit: { count: jest.fn().mockResolvedValue(0) },
    $executeRaw: jest.fn().mockResolvedValue(1),
    $transaction: jest.fn((fn: any) => fn(mockPrismaService)),
  };

  const mockRedisService = {
    client: {
      publish: jest.fn(),
    },
  };
  const bus = new EventEmitter2();
  const realtime = {
    broadcastTenantUpdate: jest.fn(),
    broadcastQueueUpdate: jest.fn(),
    broadcastVisitUpdate: jest.fn(),
  };

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        AppointmentService,
        { provide: PrismaService, useValue: mockPrismaService },
        { provide: RedisService, useValue: mockRedisService },
        { provide: EventEmitter2, useValue: bus },
        { provide: RealtimeBus, useValue: realtime },
      ],
    }).compile();

    service = module.get<AppointmentService>(AppointmentService);
    prisma = module.get<PrismaService>(PrismaService);
  });

  afterEach(() => {
    bus.removeAllListeners();
    jest.clearAllMocks();
  });

  describe('create', () => {
    it('should create an appointment if no conflict', async () => {
      mockPrismaService.tenant.findUnique.mockResolvedValue({
        appointmentApprovalMode: 'MANUAL',
      });
      mockPrismaService.appointment.findFirst.mockResolvedValue(null);
      mockPrismaService.appointment.create.mockResolvedValue({ id: 'app1' });

      const result = await service.create({
        staffId: 's1',
        scheduledStart: new Date('2026-01-01T10:00:00Z'),
        scheduledEnd: new Date('2026-01-01T11:00:00Z'),
      } as any);

      expect(result.id).toBe('app1');
      expect(mockPrismaService.appointment.create).toHaveBeenCalled();
    });

    it('emits AppointmentCreated for listeners and broadcasts to the tenant room', async () => {
      const seen: any[] = [];
      bus.on(DomainEvents.AppointmentCreated, (e) => seen.push(e));
      mockPrismaService.tenant.findUnique.mockResolvedValue({
        appointmentApprovalMode: 'AUTO',
      });
      mockPrismaService.appointment.findFirst.mockResolvedValue(null);
      mockPrismaService.appointment.create.mockResolvedValue({
        id: 'app2',
        tenantId: 't1',
        locationId: 'l1',
      });

      const result = await service.create(
        {
          staffId: 's1',
          scheduledStart: new Date('2026-01-01T10:00:00Z'),
          scheduledEnd: new Date('2026-01-01T11:00:00Z'),
        } as any,
        { suppressNotification: true },
      );

      expect(result.id).toBe('app2');
      expect(seen).toHaveLength(1);
      expect(seen[0]).toMatchObject({
        tenantId: 't1',
        appointmentId: 'app2',
        locationId: 'l1',
        suppressNotification: true,
      });
      expect(realtime.broadcastTenantUpdate).toHaveBeenCalledWith(
        't1',
        'APPOINTMENT_CREATED',
        expect.anything(),
      );
    });

    it('should throw ConflictException if staff is already booked', async () => {
      mockPrismaService.appointment.findFirst.mockResolvedValue({
        id: 'existing',
      });

      await expect(
        service.create({
          staffId: 's1',
          scheduledStart: new Date('2026-01-01T10:00:00Z'),
          scheduledEnd: new Date('2026-01-01T11:00:00Z'),
        } as any),
      ).rejects.toThrow(ConflictException);

      expect(mockPrismaService.appointment.create).not.toHaveBeenCalled();
    });
  });

  describe('update', () => {
    it('should throw ConflictException if updated time conflicts', async () => {
      // existing appointment
      mockPrismaService.appointment.findFirst.mockResolvedValueOnce({
        id: 'app1',
        staffId: 's1',
        scheduledStart: new Date('2026-01-01T10:00:00Z'),
        scheduledEnd: new Date('2026-01-01T11:00:00Z'),
        status: 'SCHEDULED',
      });

      // overlapping appointment found
      mockPrismaService.appointment.findFirst.mockResolvedValueOnce({
        id: 'existing',
      });

      await expect(
        service.update('app1', 't1', {
          scheduledStart: new Date('2026-01-01T12:00:00Z'),
          scheduledEnd: new Date('2026-01-01T13:00:00Z'),
        } as any),
      ).rejects.toThrow(ConflictException);

      expect(mockPrismaService.appointment.update).not.toHaveBeenCalled();
    });

    function arrangeStatusChange(from: string, to: string) {
      const existing = {
        id: 'app1',
        tenantId: 't1',
        locationId: 'l1',
        staffId: null,
        status: from,
        scheduledStart: new Date('2026-01-01T10:00:00Z'),
        scheduledEnd: new Date('2026-01-01T11:00:00Z'),
        customerNotes: null,
      };
      mockPrismaService.appointment.findFirst.mockResolvedValueOnce(existing);
      mockPrismaService.appointment.update.mockResolvedValueOnce({
        ...existing,
        status: to,
        customer: { name: 'Ann', phone: '+27820000000' },
        location: { name: 'Main' },
      });
      mockPrismaService.visit.updateMany = jest
        .fn()
        .mockResolvedValue({ count: 0 });
    }

    it('emits a status-changed event for the WhatsApp listener and an updated event for calendar sync', async () => {
      const status: any[] = [];
      const updated: any[] = [];
      bus.on(DomainEvents.AppointmentStatusChanged, (e) => status.push(e));
      bus.on(DomainEvents.AppointmentUpdated, (e) => updated.push(e));
      arrangeStatusChange('PENDING_APPROVAL', 'SCHEDULED');

      await service.update('app1', 't1', { status: 'SCHEDULED' } as any);

      expect(status).toHaveLength(1);
      expect(status[0]).toMatchObject({
        change: 'APPROVED',
        tenantId: 't1',
        customerName: 'Ann',
        customerPhone: '+27820000000',
        locationName: 'Main',
      });
      expect(updated).toEqual([
        expect.objectContaining({ tenantId: 't1', appointmentId: 'app1' }),
      ]);
    });

    it('emits AppointmentClosed (fee + waitlist hook) on cancellation', async () => {
      const closed: any[] = [];
      bus.on(DomainEvents.AppointmentClosed, (e) => closed.push(e));
      arrangeStatusChange('SCHEDULED', 'CANCELLED');

      await service.update('app1', 't1', {
        status: 'CANCELLED',
        notes: 'sick',
      } as any);

      expect(closed).toHaveLength(1);
      expect(closed[0].previousStatus).toBe('SCHEDULED');
      expect(closed[0].appointment.status).toBe('CANCELLED');
    });

    it('does not emit status or closed events when the status is unchanged', async () => {
      const seen: string[] = [];
      bus.on(DomainEvents.AppointmentClosed, () => seen.push('closed'));
      bus.on(DomainEvents.AppointmentStatusChanged, () => seen.push('status'));
      arrangeStatusChange('SCHEDULED', 'SCHEDULED');

      await service.update('app1', 't1', { notes: 'x' });

      expect(seen).toEqual([]);
    });
  });

  describe('remove', () => {
    it('emits AppointmentDeleted carrying the calendar link of the deleted row', async () => {
      const seen: any[] = [];
      bus.on(DomainEvents.AppointmentDeleted, (e) => seen.push(e));
      mockPrismaService.appointment.findFirst.mockResolvedValueOnce({
        id: 'app1',
        tenantId: 't1',
        locationId: 'l1',
        googleEventId: 'g1',
        googleEventCalendarId: 'c1',
      });
      mockPrismaService.appointment.delete.mockResolvedValueOnce({
        id: 'app1',
      });

      await service.remove('app1', 't1');

      expect(seen).toEqual([
        expect.objectContaining({
          tenantId: 't1',
          appointmentId: 'app1',
          locationId: 'l1',
          googleEventId: 'g1',
          googleEventCalendarId: 'c1',
        }),
      ]);
    });
  });
});
