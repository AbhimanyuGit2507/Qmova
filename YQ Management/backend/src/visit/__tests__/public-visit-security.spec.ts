import { Test, TestingModule } from '@nestjs/testing';
import {
  BadRequestException,
  ForbiddenException,
  NotFoundException,
  UnauthorizedException,
} from '@nestjs/common';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { VisitPublicService } from '../visit-public.service';
import { PublicVisitController } from '../public-visit.controller';
import { TokenController } from '../token.controller';
import { VisitIntakeService } from '../visit-intake.service';
import { VisitStepService } from '../../visit-step/visit-step.service';
import { VisitLifecycleService } from '../visit-lifecycle.service';
import { AppointmentService } from '../../appointment/appointment.service';
import { BlockOffService } from '../../block-off/block-off.service';
import { PrismaService } from '../../prisma/prisma.service';
import { RedisService } from '../../redis/redis.service';
import { WhatsappService } from '../../whatsapp/whatsapp.service';
import { MultiTenantEmailService } from '../../email/multi-tenant-email.service';
import { VisitService } from '../visit.service';
import { NotificationsService } from '../../notifications/notifications.service';
import { SubscriptionService } from '../../subscription/subscription.service';
import { ServiceService } from '../../service/service.service';
import { computeOnlinePaymentEligibility } from '../online-payment-eligibility';

describe('Wave 1 Public Visit Security Hardening', () => {
  describe('VisitPublicService & VisitStepService reject Visit.id fallback', () => {
    let visitPublicService: VisitPublicService;
    let visitStepService: VisitStepService;
    let mockPrisma: any;

    beforeEach(async () => {
      mockPrisma = {
        visit: {
          findFirst: jest.fn(),
          update: jest.fn(),
        },
        visitStep: {
          findFirst: jest.fn(),
        },
      };

      const module: TestingModule = await Test.createTestingModule({
        providers: [
          VisitPublicService,
          VisitStepService,
          { provide: PrismaService, useValue: mockPrisma },
          { provide: EventEmitter2, useValue: { emit: jest.fn() } },
          { provide: NotificationsService, useValue: { send: jest.fn() } },
        ],
      }).compile();

      visitPublicService = module.get(VisitPublicService);
      visitStepService = module.get(VisitStepService);
    });

    it('rejects Visit.id on findOnePublic with a backward-safe ForbiddenException and never uses OR id lookup', async () => {
      mockPrisma.visit.findFirst
        .mockResolvedValueOnce(null) // accessToken lookup misses
        .mockResolvedValueOnce({ id: 'broadcast-visit-uuid' }); // legacy id check hits

      await expect(
        visitPublicService.findOnePublic('broadcast-visit-uuid'),
      ).rejects.toThrow(ForbiddenException);

      expect(mockPrisma.visit.findFirst).toHaveBeenNthCalledWith(
        1,
        expect.objectContaining({
          where: { accessToken: 'broadcast-visit-uuid' },
        }),
      );
    });

    it('throws NotFoundException when neither accessToken nor Visit.id exists', async () => {
      mockPrisma.visit.findFirst
        .mockResolvedValueOnce(null)
        .mockResolvedValueOnce(null);

      await expect(
        visitPublicService.cancelPublicVisit('non-existent-token'),
      ).rejects.toThrow(NotFoundException);
    });

    it('rejects Visit.id on cancelPublicVisit, rateVisit, confirmPublicVisit, getRescheduleSlotsPublic, reschedulePublicVisit', async () => {
      for (const invoke of [
        () => visitPublicService.cancelPublicVisit('legacy-id'),
        () => visitPublicService.rateVisit('legacy-id', 5),
        () => visitPublicService.confirmPublicVisit('legacy-id'),
        () =>
          visitPublicService.getRescheduleSlotsPublic(
            'legacy-id',
            '2099-01-01',
          ),
        () =>
          visitPublicService.reschedulePublicVisit(
            'legacy-id',
            '2099-01-01T10:00:00Z',
          ),
      ]) {
        mockPrisma.visit.findFirst
          .mockResolvedValueOnce(null)
          .mockResolvedValueOnce({ id: 'legacy-id' });
        await expect(invoke()).rejects.toThrow(ForbiddenException);
      }
    });

    it('rejects Visit.id on VisitStepService public form/skip/order/revert methods', async () => {
      for (const invoke of [
        () => visitStepService.skipStepPublic('legacy-id', 'step-1'),
        () =>
          visitStepService.submitFormPublic('legacy-id', 'step-1', { a: 1 }),
        () => visitStepService.submitOrderPublic('legacy-id', 'step-1', []),
        () => visitStepService.revertStepPublic('legacy-id', 'step-1'),
      ]) {
        mockPrisma.visitStep.findFirst
          .mockResolvedValueOnce(null)
          .mockResolvedValueOnce({ id: 'step-1' });
        await expect(invoke()).rejects.toThrow(ForbiddenException);
      }
    });
  });

  describe('PublicVisitController confirm-counter-payment & abandon-pending-payment auth', () => {
    let controller: PublicVisitController;
    let mockPrisma: any;
    let mockRedis: any;

    beforeEach(async () => {
      mockPrisma = {
        visit: {
          findMany: jest.fn(),
          findFirst: jest.fn(),
          update: jest.fn(),
          updateMany: jest.fn(),
        },
        bookingPayment: {
          findFirst: jest.fn(),
          create: jest.fn(),
          update: jest.fn(),
          updateMany: jest.fn(),
        },
        outboxEvent: {
          create: jest.fn(),
        },
      };
      mockPrisma.$transaction = jest.fn((cb: (tx: any) => Promise<any>) =>
        cb(mockPrisma),
      );
      mockRedis = {
        client: {
          get: jest.fn(),
          del: jest.fn().mockResolvedValue(1),
          publish: jest.fn().mockResolvedValue(1),
        },
        visitEvents$: { pipe: jest.fn() },
      };

      const module: TestingModule = await Test.createTestingModule({
        controllers: [PublicVisitController],
        providers: [
          { provide: VisitService, useValue: {} },
          { provide: RedisService, useValue: mockRedis },
          { provide: WhatsappService, useValue: {} },
          { provide: PrismaService, useValue: mockPrisma },
          { provide: VisitStepService, useValue: {} },
          { provide: MultiTenantEmailService, useValue: {} },
        ],
      }).compile();

      controller = module.get(PublicVisitController);
    });

    it('rejects bare visitIds without accessToken or OTP on confirm-counter-payment', async () => {
      await expect(
        controller.confirmCounterPayment({ visitIds: ['visit-1'] }, {
          cookies: {},
        } as any),
      ).rejects.toThrow(UnauthorizedException);
      expect(mockPrisma.visit.update).not.toHaveBeenCalled();
    });

    it('rejects bare visitIds without accessToken or OTP on abandon-pending-payment', async () => {
      await expect(
        controller.abandonPendingPayment({ visitIds: ['visit-1'] }, {
          cookies: {},
        } as any),
      ).rejects.toThrow(UnauthorizedException);
      expect(mockPrisma.visit.updateMany).not.toHaveBeenCalled();
    });

    it('rejects mismatched accessToken targeting an existing pending visit', async () => {
      mockPrisma.visit.findMany.mockResolvedValueOnce([]);
      mockPrisma.visit.findFirst.mockResolvedValueOnce({ id: 'visit-1' });

      await expect(
        controller.confirmCounterPayment(
          { visitIds: ['visit-1'], tokens: ['wrong-token'] },
          { cookies: {} } as any,
        ),
      ).rejects.toThrow(ForbiddenException);
    });

    it('requires OTP on confirm-counter-payment when visit was not otpVerified and tenant OTP is enabled', async () => {
      mockPrisma.visit.findMany.mockResolvedValueOnce([
        {
          id: 'visit-1',
          tenantId: 'ten-1',
          accessToken: 'good-token',
          currentState: 'PENDING_PAYMENT',
          metadata: { otpVerified: false },
          customer: { phone: '+27821234567' },
          tenant: {
            selfServeOtpEnabled: true,
            whatsappConnected: true,
            customerExperience: {
              otp: { requiredOnBooking: true, channels: ['whatsapp'] },
            },
          },
          service: {
            allowOfflinePayment: true,
            serviceFlow: { checkinPayMode: 'BOTH' },
          },
        },
      ]);

      await expect(
        controller.confirmCounterPayment(
          { visitIds: ['visit-1'], tokens: ['good-token'] },
          { cookies: {} } as any,
        ),
      ).rejects.toThrow(BadRequestException);
    });

    it('allows confirm-counter-payment when valid accessToken and otpVerified=true', async () => {
      mockPrisma.visit.findMany
        .mockResolvedValueOnce([
          {
            id: 'visit-1',
            tenantId: 'ten-1',
            queueId: 'q-1',
            displayId: 'Q001',
            customerId: 'cust-1',
            accessToken: 'good-token',
            currentState: 'PENDING_PAYMENT',
            metadata: { otpVerified: true },
            service: {
              name: 'Consult',
              basePrice: 1500,
              priceCurrency: 'ZAR',
              allowOfflinePayment: true,
              serviceFlow: { checkinPayMode: 'BOTH' },
            },
          },
        ])
        .mockResolvedValueOnce([{ id: 'visit-1', currentState: 'WAITING' }]);

      const res = await controller.confirmCounterPayment(
        { visitIds: ['visit-1'], tokens: ['good-token'] },
        { cookies: {} } as any,
      );
      expect(res.success).toBe(true);
      expect(res.count).toBe(1);
      expect(mockPrisma.visit.update).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { id: 'visit-1' },
          data: expect.objectContaining({ currentState: 'WAITING' }),
        }),
      );
    });

    it('allows abandon-pending-payment when valid accessToken is provided', async () => {
      mockPrisma.visit.findMany.mockResolvedValueOnce([{ id: 'visit-1' }]);

      const res = await controller.abandonPendingPayment(
        { visitIds: ['visit-1'], tokens: ['good-token'] },
        { cookies: {} } as any,
      );
      expect(res).toEqual({ success: true, count: 1 });
      expect(mockPrisma.visit.updateMany).toHaveBeenCalled();
    });

    const otherCustomersVisit = {
      id: 'victim-visit',
      tenantId: 'tenant-1',
      customer: { phone: '+27820000002', email: 'victim@example.com' },
    };

    it('rejects an OTP for the caller phone targeting another customer visit (confirm-counter-payment)', async () => {
      mockPrisma.visit.findMany.mockResolvedValueOnce([otherCustomersVisit]);
      mockRedis.client.get.mockResolvedValue('123456');

      await expect(
        controller.confirmCounterPayment(
          { visitIds: ['victim-visit'], otp: '123456', phone: '+27820000001' },
          { cookies: {} } as any,
        ),
      ).rejects.toThrow(ForbiddenException);
      expect(mockPrisma.visit.update).not.toHaveBeenCalled();
    });

    it('rejects own-phone OTP paired with the victim email (identity confusion)', async () => {
      mockPrisma.visit.findMany.mockResolvedValueOnce([otherCustomersVisit]);
      mockRedis.client.get.mockImplementation(async (k: string) =>
        k.endsWith(':+27820000001') ? '123456' : null,
      );

      await expect(
        controller.confirmCounterPayment(
          {
            visitIds: ['victim-visit'],
            otp: '123456',
            phone: '+27820000001',
            email: 'victim@example.com',
          },
          { cookies: {} } as any,
        ),
      ).rejects.toThrow(ForbiddenException);
      expect(mockPrisma.visit.update).not.toHaveBeenCalled();
    });

    it('rejects a different-country number sharing the last nine digits', async () => {
      mockPrisma.visit.findMany.mockResolvedValueOnce([otherCustomersVisit]);
      mockRedis.client.get.mockResolvedValue('123456');

      await expect(
        controller.abandonPendingPayment(
          { visitIds: ['victim-visit'], otp: '123456', phone: '+44820000002' },
          { cookies: {} } as any,
        ),
      ).rejects.toThrow(ForbiddenException);
      expect(mockPrisma.visit.updateMany).not.toHaveBeenCalled();
    });

    it('rejects an OTP for the caller phone targeting another customer visit (abandon-pending-payment)', async () => {
      mockPrisma.visit.findMany.mockResolvedValueOnce([otherCustomersVisit]);
      mockRedis.client.get.mockResolvedValue('123456');

      await expect(
        controller.abandonPendingPayment(
          { visitIds: ['victim-visit'], otp: '123456', phone: '0820000001' },
          { cookies: {} } as any,
        ),
      ).rejects.toThrow(ForbiddenException);
      expect(mockPrisma.visit.updateMany).not.toHaveBeenCalled();
    });

    it('allows the OTP path when the phone matches the visit customer in another format', async () => {
      mockPrisma.visit.findMany.mockResolvedValueOnce([
        { ...otherCustomersVisit, id: 'own-visit' },
      ]);
      mockRedis.client.get.mockResolvedValue('123456');

      const res = await controller.abandonPendingPayment(
        { visitIds: ['own-visit'], otp: '123456', phone: '082 000 0002' },
        { cookies: {} } as any,
      );
      expect(res).toEqual({ success: true, count: 1 });
    });
  });

  describe('1-799 ZAR-cent & counter-fallback OTP bypass closure', () => {
    it('computeOnlinePaymentEligibility returns canChargeOnline=false for 1-799 ZAR cents on Stripe', () => {
      const res = computeOnlinePaymentEligibility({
        paymentAccount: {
          accountStatus: 'ENABLED',
          provider: 'stripe',
          chargesEnabled: true,
          connectedAccountId: 'acct_123',
        },
        service: {
          basePrice: 500, // R5.00 < R8.00 Stripe minimum
          priceCurrency: 'ZAR',
          allowOfflinePayment: false,
        },
        serviceFlow: {
          isActive: true,
          paymentTiming: 'BOOKING',
          checkinPayMode: 'STRIPE_ONLY',
        },
      });
      expect(res.minRequiredAmount).toBe(800);
      expect(res.canChargeOnline).toBe(false);
      expect(res.isOnlineBooking).toBe(false);
    });

    it('TokenController does NOT bypass OTP for 1-799 ZAR-cent Stripe service', async () => {
      const mockPrisma = {
        service: {
          findUnique: jest.fn().mockResolvedValue({
            id: 'svc-1',
            basePrice: 500,
            priceCurrency: 'ZAR',
            allowOfflinePayment: false,
            serviceFlow: {
              isActive: true,
              paymentTiming: 'BOOKING',
              checkinPayMode: 'STRIPE_ONLY',
            },
            tenant: {
              id: 'ten-1',
              name: 'Clinic',
              whatsappConnected: true,
              selfServeOtpEnabled: true,
              customerExperience: {
                otp: { requiredOnBooking: true, channels: ['whatsapp'] },
              },
              paymentAccount: {
                accountStatus: 'ENABLED',
                provider: 'stripe',
                chargesEnabled: true,
                connectedAccountId: 'acct_123',
              },
              subscriptions: [],
            },
          }),
        },
      };
      const mockRedis = {
        client: {
          set: jest.fn().mockResolvedValue('OK'),
          del: jest.fn().mockResolvedValue(1),
        },
      };
      const module: TestingModule = await Test.createTestingModule({
        controllers: [TokenController],
        providers: [
          { provide: PrismaService, useValue: mockPrisma },
          { provide: RedisService, useValue: mockRedis },
          {
            provide: WhatsappService,
            useValue: {
              sendToTenant: jest.fn().mockResolvedValue({ success: true }),
            },
          },
          { provide: MultiTenantEmailService, useValue: {} },
        ],
      }).compile();

      const controller = module.get(TokenController);
      const res: any = await controller.requestOtp({
        phone: '+27821234567',
        serviceId: 'svc-1',
        payAtCounter: false,
      });

      expect(res.bypassOtp).toBeUndefined();
      expect(res.success).toBe(true);
      expect(res.channel).toBe('whatsapp');
      expect(mockRedis.client.set).toHaveBeenCalled();
    });

    it('VisitIntakeService.joinMultiple requires OTP for 1-799 ZAR-cent Stripe service instead of bypassing', async () => {
      const mockPrisma: any = {
        service: {
          findUnique: jest.fn().mockResolvedValue({
            id: 'svc-1',
            tenantId: 'ten-1',
            locationId: 'loc-1',
            basePrice: 500,
            priceCurrency: 'ZAR',
            allowOfflinePayment: false,
            queues: [{ id: 'q-1', status: 'ACTIVE' }],
            location: { timezone: 'Africa/Johannesburg' },
          }),
        },
        tenant: {
          findUnique: jest.fn().mockResolvedValue({
            id: 'ten-1',
            whatsappConnected: true,
            selfServeOtpEnabled: true,
            customerExperience: {
              otp: { requiredOnBooking: true, channels: ['whatsapp'] },
            },
            paymentAccount: {
              accountStatus: 'ENABLED',
              provider: 'stripe',
              chargesEnabled: true,
              connectedAccountId: 'acct_123',
            },
          }),
        },
        serviceFlow: {
          findFirst: jest.fn().mockResolvedValue({
            isActive: true,
            paymentTiming: 'BOOKING',
            checkinPayMode: 'STRIPE_ONLY',
          }),
        },
      };
      mockPrisma.$transaction = jest.fn((cb: (tx: any) => Promise<any>) =>
        cb(mockPrisma),
      );
      const mockRedis = {
        client: {
          get: jest.fn((key: string) =>
            Promise.resolve(key.includes(':fails:') ? '0' : '123456'),
          ),
          incr: jest.fn().mockResolvedValue(1),
          expire: jest.fn().mockResolvedValue(1),
        },
      };

      const module: TestingModule = await Test.createTestingModule({
        providers: [
          VisitIntakeService,
          { provide: PrismaService, useValue: mockPrisma },
          { provide: RedisService, useValue: mockRedis },
          { provide: SubscriptionService, useValue: {} },
          { provide: AppointmentService, useValue: {} },
          { provide: ServiceService, useValue: {} },
          { provide: BlockOffService, useValue: {} },
          { provide: VisitStepService, useValue: {} },
          { provide: VisitLifecycleService, useValue: {} },
        ],
      }).compile();

      const intake = module.get(VisitIntakeService);
      await expect(
        intake.joinMultiple({
          customerName: 'Attacker',
          phone: '+27821234567',
          payAtCounter: false,
          bookings: [{ serviceId: 'svc-1' }],
        }),
      ).rejects.toThrow('OTP is required');
    });
  });
});
