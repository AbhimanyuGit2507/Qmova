import { Test, TestingModule } from '@nestjs/testing';
import { VisitStepService } from '../visit-step.service';
import { PrismaService } from '../../prisma/prisma.service';
import { NotificationsService } from '../../notifications/notifications.service';

describe('VisitStepService', () => {
  let service: VisitStepService;
  // Plain mock object: jest.Mocked<PrismaService> trips unbound-method on expect().
  let prisma: any;

  beforeEach(async () => {
    const prismaMock = {
      serviceFlow: {
        findUnique: jest.fn(),
      },
      visitStep: {
        createMany: jest.fn(),
        findMany: jest.fn().mockResolvedValue([{ id: 'mock-step' }]),
        count: jest.fn().mockResolvedValue(0),
        updateMany: jest.fn(),
      },
      visitStepEvent: {
        createMany: jest.fn(),
      },
    };

    const notifMock = {
      send: jest.fn(),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        VisitStepService,
        { provide: PrismaService, useValue: prismaMock },
        { provide: NotificationsService, useValue: notifMock },
      ],
    }).compile();

    service = module.get<VisitStepService>(VisitStepService);
    prisma = module.get(PrismaService);
  });

  it('a payment stage asks for the whole bill, parts included', async () => {
    prisma.visitStep.findUnique = jest.fn().mockResolvedValue({
      id: 's1',
      visitId: 'v1',
      tenantId: 't1',
      name: 'Pay',
      type: 'PAYMENT',
      status: 'ACTIVE',
      visit: {
        customer: { name: 'Themba' },
        lineItems: [
          { name: 'Service', quantity: 1, unitPrice: 180000 },
          { name: 'Brake pads', quantity: 2, unitPrice: 42500 },
        ],
        service: { name: 'Service', basePrice: 180000, priceCurrency: 'ZAR' },
        tenant: { taxConfig: { country: 'ZA', defaultTaxRatePercent: 0 } },
      },
    });
    // The base price is paid; the parts are not.
    prisma.bookingPayment = {
      findMany: jest
        .fn()
        .mockResolvedValue([{ status: 'SUCCEEDED', amount: 180000 }]),
    };
    await expect(
      service.advanceStep('t1', 's1', 'staff', { outcome: 'COMPLETED' }),
    ).rejects.toMatchObject({
      status: 402,
      response: { amountDue: 85000, currency: 'ZAR' },
    });
  });

  describe('instantiateStepsForVisit', () => {
    it('should silently return if no active flow is found', async () => {
      prisma.serviceFlow.findUnique.mockResolvedValue(null);
      await service.instantiateStepsForVisit('t1', 'v1', 's1');
      expect(prisma.visitStep.createMany).not.toHaveBeenCalled();
    });

    it('keeps the stages a booking already has when the customer checks in', async () => {
      prisma.visitStep.count.mockResolvedValueOnce(2);
      prisma.serviceFlow.findUnique.mockResolvedValue({
        isActive: true,
        steps: [
          { id: 'a', type: 'SERVICE', transitions: [], stepOrder: 1 },
          {
            id: 'b',
            type: 'FORM',
            transitions: [],
            stepOrder: 2,
            deferredByDays: 3,
          },
        ],
      } as any);

      await service.instantiateStepsForVisit('t1', 'v1', 's1');

      expect(prisma.visitStep.createMany).not.toHaveBeenCalled();
      // Three days after the visit, not after the booking.
      expect(prisma.visitStep.updateMany).toHaveBeenCalledTimes(1);
      expect(prisma.visitStep.updateMany.mock.calls[0][0].where).toMatchObject({
        visitId: 'v1',
        templateStepId: 'b',
      });
    });

    it('should ignore CHECK_IN and CHECK_OUT steps', async () => {
      prisma.serviceFlow.findUnique.mockResolvedValue({
        isActive: true,
        steps: [
          { type: 'CHECK_IN', transitions: [] },
          { type: 'CHECK_OUT', transitions: [] },
        ],
      } as any);

      await service.instantiateStepsForVisit('t1', 'v1', 's1');
      expect(prisma.visitStep.createMany).not.toHaveBeenCalled();
    });

    it('should correctly calculate entitlements based on accompanyingGuests + 1', async () => {
      prisma.serviceFlow.findUnique.mockResolvedValue({
        isActive: true,
        steps: [
          {
            id: 'template1',
            type: 'COLLECTION',
            transitions: [],
            entitlementFormula: 'accompanyingGuests + 1',
            entitlementFixed: 0,
            stepOrder: 1,
            trigger: 'MANUAL_STAFF',
          },
        ],
      } as any);

      await service.instantiateStepsForVisit('t1', 'v1', 's1', {
        accompanyingGuests: 2,
      });

      expect(prisma.visitStep.createMany).toHaveBeenCalledWith({
        data: [
          expect.objectContaining({
            templateStepId: 'template1',
            status: 'PENDING',
            quantityAllocated: 3, // 2 + 1
          }),
        ],
      });
    });

    it('should auto-activate if the first step trigger is AUTOMATIC', async () => {
      prisma.serviceFlow.findUnique.mockResolvedValue({
        isActive: true,
        steps: [
          {
            id: 'template1',
            type: 'SERVICE',
            transitions: [],
            trigger: 'AUTOMATIC',
            stepOrder: 1,
          },
        ],
      } as any);

      await service.instantiateStepsForVisit('t1', 'v1', 's1');

      expect(prisma.visitStep.createMany).toHaveBeenCalledWith({
        data: [
          expect.objectContaining({
            templateStepId: 'template1',
            status: 'PENDING',
          }),
        ],
      });
    });
  });
});
