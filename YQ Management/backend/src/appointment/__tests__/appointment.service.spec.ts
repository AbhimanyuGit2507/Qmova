import { Test, TestingModule } from '@nestjs/testing';
import { AppointmentService } from '../appointment.service';
import { WhatsappService } from '../../whatsapp/whatsapp.service';
import { RedisService } from '../../redis/redis.service';
import { PrismaService } from '../../prisma/prisma.service';
import { ConflictException } from '@nestjs/common';
import { AppointmentLifecycleBus } from '../appointment-lifecycle.bus';
import { QueueGateway } from '../../queue/queue.gateway';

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
  const mockWhatsappService = {};
  const bus = new AppointmentLifecycleBus();

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        AppointmentService,
        { provide: PrismaService, useValue: mockPrismaService },
        { provide: WhatsappService, useValue: mockWhatsappService },
        { provide: RedisService, useValue: mockRedisService },
        { provide: AppointmentLifecycleBus, useValue: bus },
        {
          provide: QueueGateway,
          useValue: {
            broadcastTenantUpdate: jest.fn(),
            server: { to: jest.fn().mockReturnThis(), emit: jest.fn() },
          },
        },
      ],
    }).compile();

    service = module.get<AppointmentService>(AppointmentService);
    prisma = module.get<PrismaService>(PrismaService);
  });

  afterEach(() => {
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

    it('emits a lifecycle event for integrations, and a failing listener never fails the booking', async () => {
      const seen: any[] = [];
      bus.register({ onAppointmentLifecycle: (e) => void seen.push(e) });
      bus.register({
        onAppointmentLifecycle: () => {
          throw new Error('calendar queue down');
        },
      });
      mockPrismaService.tenant.findUnique.mockResolvedValue({
        appointmentApprovalMode: 'AUTO',
      });
      mockPrismaService.appointment.findFirst.mockResolvedValue(null);
      mockPrismaService.appointment.create.mockResolvedValue({
        id: 'app2',
        tenantId: 't1',
        locationId: 'l1',
      });

      const result = await service.create({
        staffId: 's1',
        scheduledStart: new Date('2026-01-01T10:00:00Z'),
        scheduledEnd: new Date('2026-01-01T11:00:00Z'),
      } as any);
      await new Promise((r) => setImmediate(r));

      expect(result.id).toBe('app2');
      expect(seen).toEqual([
        {
          type: 'created',
          tenantId: 't1',
          appointmentId: 'app2',
          locationId: 'l1',
        },
      ]);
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
  });
});
