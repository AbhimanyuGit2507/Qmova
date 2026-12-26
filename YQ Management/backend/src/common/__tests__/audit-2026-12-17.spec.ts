import { ForbiddenException, Logger, ValidationPipe } from '@nestjs/common';
import { AuthController } from '../../auth/auth.controller';
import { AuthService } from '../../auth/auth.service';
import { BillingException } from '../../billing/errors/billing-exceptions';
import { PublicCheckinService } from '../../public-checkin/public-checkin.service';
import { QueueService } from '../../queue/queue.service';
import { CreateStepDto } from '../../service-flow/dto/create-step.dto';
import { ServiceFlowService } from '../../service-flow/service-flow.service';
import { ServiceService } from '../../service/service.service';
import { TenantController } from '../../tenant/tenant.controller';
import { VisitPublicService } from '../../visit/visit-public.service';
import { VisitQueryService } from '../../visit/visit-query.service';
import { formatDistance } from '../distance';
import { resolveTvPrivacyMode } from '../privacy.util';

// Audit 2026-12-17, Appendix A: the backend rows that were OPEN or PARTLY.
const make = <T>(cls: { prototype: T }, deps: Record<string, unknown>): T =>
  Object.assign(Object.create(cls.prototype as object), deps) as T;

describe('tracker confirm', () => {
  const run = (scheduledTime: Date) => {
    const update = jest.fn();
    const svc = make(VisitPublicService, {
      prisma: {
        visit: {
          findFirst: jest.fn().mockResolvedValue({
            id: 'v1',
            currentState: 'SCHEDULED',
            scheduledTime,
            location: { timezone: 'Africa/Johannesburg' },
            tenant: {},
          }),
          update,
        },
        outboxEvent: { create: jest.fn() },
      },
    });
    return { update, result: svc.confirmPublicVisit('tok') };
  };

  it('rejects a booking for a later day without writing', async () => {
    const { update, result } = run(new Date(Date.now() + 3 * 86_400_000));
    await expect(result).rejects.toThrow('later day');
    expect(update).not.toHaveBeenCalled();
  });

  it('checks in a booking for today', async () => {
    const { update, result } = run(new Date());
    await result;
    expect(update).toHaveBeenCalled();
  });
});

describe('scanner payment method', () => {
  it('reads BookingPayment.method', async () => {
    const svc = make(VisitQueryService, {
      prisma: {
        visit: {
          findFirst: jest.fn().mockResolvedValue({
            id: 'v1',
            tenantId: 't1',
            currentState: 'CHECKED_IN',
            visitSteps: [],
            bookingPayments: [
              { status: 'SUCCEEDED', method: 'CASH', amount: 100 },
            ],
          }),
        },
      },
    });
    const res: any = await svc.validateToken('A-1', 't1');
    expect(res.paymentSummary.method).toBe('CASH');
  });
});

describe('requiresPayment follows the payment policy', () => {
  const create = async (data: Record<string, unknown>) => {
    const serviceCreate = jest.fn().mockResolvedValue({ id: 's1' });
    const createQueue = jest.fn();
    const svc = make(ServiceService, {
      prisma: {
        location: { findFirst: jest.fn().mockResolvedValue({ id: 'l1' }) },
        extendedClient: {
          service: { create: serviceCreate, count: jest.fn() },
          serviceFlow: { create: jest.fn() },
        },
      },
      subscriptionService: { checkLimit: jest.fn() },
      queueService: { createQueue },
    });
    await svc.create('t1', {
      name: 'Haircut',
      expectedDuration: 30,
      locationId: 'l1',
      basePrice: 15000,
      ...data,
    });
    return {
      requiresPayment: serviceCreate.mock.calls[0][0].data.requiresPayment,
      queueName: createQueue.mock.calls[0][1].name,
    };
  };

  it('is false only when collection is explicitly turned off', async () => {
    // No timing chosen: keep the gate, the service may never get a flow.
    expect((await create({})).requiresPayment).toBe(true);
    expect((await create({ paymentTiming: 'NONE' })).requiresPayment).toBe(
      false,
    );
  });

  it('is true when the flow collects', async () => {
    expect((await create({ paymentTiming: 'CHECKOUT' })).requiresPayment).toBe(
      true,
    );
  });

  it('names the default queue after the service, without a possessive', async () => {
    expect((await create({})).queueName).toBe('Haircut');
  });

  const update = async (flowTiming: string, data: Record<string, unknown>) => {
    const serviceUpdate = jest.fn().mockResolvedValue({ queues: [] });
    const svc = make(ServiceService, {
      prisma: {
        extendedClient: { service: { update: serviceUpdate } },
        serviceFlow: { updateMany: jest.fn() },
      },
      findOne: jest.fn().mockResolvedValue({
        id: 's1',
        basePrice: 15000,
        paymentMode: 'NONE',
        serviceFlow: { paymentTiming: flowTiming },
      }),
      validateStripePricingLimit: jest.fn(),
    });
    await svc.update('s1', 't1', data);
    return serviceUpdate.mock.calls[0][0].data.requiresPayment;
  };

  it('is cleared when collection is switched off', async () => {
    expect(await update('CHECKOUT', { paymentTiming: 'NONE' })).toBe(false);
  });

  it('is cleared when the price is removed', async () => {
    expect(await update('CHECKOUT', { basePrice: 0 })).toBe(false);
  });

  it('is left alone by an unrelated edit', async () => {
    expect(await update('CHECKOUT', { description: 'x' })).toBeUndefined();
  });
});

describe('public service list', () => {
  it('sends how many wait and how long a newcomer would', async () => {
    const waiting = {
      id: 'v1',
      queueId: 'q1',
      serviceId: 's1',
      currentState: 'WAITING',
      createdAt: new Date(),
      service: { expectedDuration: 20 },
      visitSteps: [],
    };
    const svc = make(ServiceService, {
      prisma: {
        extendedClient: {
          service: {
            findMany: jest
              .fn()
              .mockResolvedValue([{ id: 's1', queues: [{ id: 'q1' }] }]),
          },
        },
        queue: { findMany: jest.fn().mockResolvedValue([]) },
        blockOff: { findMany: jest.fn().mockResolvedValue([]) },
        staff: { findMany: jest.fn().mockResolvedValue([]) },
        visit: {
          findMany: jest
            .fn()
            .mockResolvedValueOnce([waiting])
            .mockResolvedValueOnce([]),
        },
      },
      isServiceOpen: jest.fn().mockResolvedValue(true),
    });
    const [service]: any = await svc.findAllPublic('t1');
    expect(service.queues).toEqual([
      {
        id: 'q1',
        waitingCount: 1,
        joinWaitMinutes: 20,
        status: 'ACTIVE',
        closedBecause: null,
      },
    ]);
  });
});

describe('Google sign-up', () => {
  it('stores User.name', async () => {
    const userCreate = jest.fn().mockResolvedValue({ id: 'u1', role: 'OWNER' });
    const svc = make(AuthService, {
      logger: { log: jest.fn(), error: jest.fn(), warn: jest.fn() },
      usersService: { findOneByEmail: jest.fn().mockResolvedValue(null) },
      prisma: {
        tenant: { create: jest.fn().mockResolvedValue({ id: 't1' }) },
        user: { create: userCreate },
      },
    });
    await svc.validateOAuthLogin('a@b.com', 'g1', 'Ada Lovelace', 'signup');
    expect(userCreate.mock.calls[0][0].data.name).toBe('Ada Lovelace');
  });
});

describe('manual new flow', () => {
  it('collects at check-out unless told otherwise', async () => {
    const flowCreate = jest.fn().mockResolvedValue({ id: 'f1' });
    const svc = make(ServiceFlowService, {
      prisma: {
        serviceFlow: { create: flowCreate, findUnique: jest.fn() },
      },
      ensureBookends: jest.fn(),
    });
    await svc.createFlow('t1', { name: 'F' });
    expect(flowCreate.mock.calls[0][0].data.paymentTiming).toBe('CHECKOUT');
  });
});

describe('PATCH /tenant/:id', () => {
  const updateTenant = jest.fn().mockResolvedValue({ id: 't1' });
  const controller = make(TenantController, {
    tenantService: { updateTenant },
  });
  const req: any = { user: { role: 'OWNER', tenantId: 't1' } };

  it('answers 403 for another workspace', async () => {
    await expect(controller.updateTenant(req, 't2', {})).rejects.toBeInstanceOf(
      ForbiddenException,
    );
  });

  it('accepts "me" as the own workspace', async () => {
    await controller.updateTenant(req, 'me', {});
    expect(updateTenant).toHaveBeenCalledWith('t1', {});
  });
});

describe('second trial start on onboarding', () => {
  it('is not logged as a failure', async () => {
    const error = jest.spyOn(Logger.prototype, 'error').mockImplementation();
    const controller = make(AuthController, {
      usersService: {
        update: jest.fn().mockResolvedValue({ id: 'u1' }),
        prisma: {
          user: {
            findUnique: jest.fn().mockResolvedValue({}),
            update: jest.fn().mockResolvedValue({ id: 'u1' }),
          },
          plan: { findFirst: jest.fn().mockResolvedValue({ id: 'p1' }) },
          tenant: { update: jest.fn() },
        },
      },
      subscriptionService: {
        startFreeTrial: jest
          .fn()
          .mockRejectedValue(new BillingException('already active')),
      },
    });
    await controller.updatePersonalSettings(
      { user: { userId: 'u1', tenantId: 't1', personalSettings: {} } } as any,
      { onboardingCompleted: true },
    );
    expect(error).not.toHaveBeenCalled();
    error.mockRestore();
  });
});

describe('geofence distance', () => {
  it('reads in km from 1000 m', () => {
    expect(formatDistance(999.4)).toBe('999 m');
    expect(formatDistance(1000)).toBe('1.0 km');
    expect(formatDistance(8_421_000)).toBe('8421 km');
  });

  it('is used by self check-in', async () => {
    const svc = make(PublicCheckinService, {
      prisma: {
        checkInOtp: { findFirst: jest.fn().mockResolvedValue({ id: 's' }) },
        visit: {
          findFirst: jest.fn().mockResolvedValue({
            id: 'v1',
            currentState: 'SCHEDULED',
            location: {
              name: 'Main',
              latitude: 0,
              longitude: 0,
              checkinRadiusMeters: 100,
            },
            tenant: {
              customerExperience: {
                geolocation: { enforceCheckinRadius: true },
              },
            },
          }),
        },
      },
    });
    await expect(
      svc.confirmCheckIn('v1', 'session', {
        latitude: 1,
        longitude: 1,
      }),
    ).rejects.toThrow(/\d km from/);
  });
});

describe('FORM stage formConfig', () => {
  const pipe = new ValidationPipe({
    whitelist: true,
    forbidNonWhitelisted: true,
  });
  const parse = (formConfig: unknown) =>
    pipe.transform(
      { stepOrder: 1, name: 'Intake', type: 'FORM', formConfig },
      { type: 'body', metatype: CreateStepDto },
    );

  it('wraps a bare array of fields', async () => {
    const fields = [{ id: 'a', label: 'Age', type: 'number' }];
    expect((await parse(fields)).formConfig).toEqual({ fields });
  });

  it('keeps the object shape', async () => {
    const config = { fields: [], title: 'x' };
    expect((await parse(config)).formConfig).toEqual(config);
  });
});

describe('TV privacy default', () => {
  it('masks names for an untouched healthcare workspace', () => {
    expect(resolveTvPrivacyMode({ businessType: 'general_practice' })).toBe(
      'MASKED_NAME',
    );
    expect(resolveTvPrivacyMode({ businessType: 'healthcare' })).toBe(
      'MASKED_NAME',
    );
  });

  it('respects an explicit choice and strict mode', () => {
    expect(
      resolveTvPrivacyMode({
        businessType: 'healthcare',
        customerExperience: { tvPrivacyMode: 'FULL_NAME' },
      }),
    ).toBe('FULL_NAME');
    expect(
      resolveTvPrivacyMode({
        businessType: 'healthcare',
        strictPrivacyMode: true,
      }),
    ).toBe('TICKET_ONLY');
    expect(resolveTvPrivacyMode({ businessType: 'barber_shop' })).toBe(
      'FULL_NAME',
    );
  });

  it('applies to the queue the TV reads', async () => {
    const svc = make(QueueService, {
      prisma: {
        queue: {
          findUnique: jest.fn().mockResolvedValue({
            tenant: { businessType: 'general_practice' },
          }),
        },
        visit: {
          findMany: jest
            .fn()
            .mockResolvedValue([{ customer: { name: 'Ada Lovelace' } }]),
        },
      },
    });
    const [visit]: any = await svc.getQueueTokens('q1');
    expect(visit.customer.name).not.toBe('Ada Lovelace');
  });
});
