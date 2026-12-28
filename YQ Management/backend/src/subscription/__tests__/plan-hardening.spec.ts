import { SubscriptionStatus } from '@prisma/client';
import { SubscriptionService } from '../subscription.service';
import { SubscriptionCron } from '../subscription.cron';
import { addBillingPeriod } from '../../payments/plan-pricing';
import { UsageService } from '../../usage/usage.service';
import { BillingException } from '../../billing/errors/billing-exceptions';

describe('Plan, Feature, Quota & Cron Hardening', () => {
  const emailServiceMock = {
    sendSubscriptionConfirmedEmail: jest.fn().mockResolvedValue(undefined),
    sendPlanExpiringEmail: jest.fn().mockResolvedValue(undefined),
    sendPlanExpiredEmail: jest.fn().mockResolvedValue(undefined),
  } as any;
  const gatewayMock = { cancelNow: jest.fn(), stopReplaced: jest.fn() } as any;

  it('merges customFeatures and customLimits into effectiveFeatures/effectiveLimits', async () => {
    const prismaMock = {
      subscription: {
        findUnique: jest.fn().mockResolvedValue({
          id: 'sub-1',
          tenantId: 't-1',
          status: SubscriptionStatus.ACTIVE,
          metadata: {
            customFeatures: { apiAccess: true, customBranding: false },
            customLimits: { maxStaff: 42 },
          },
          plan: {
            id: 'plan-1',
            name: 'Basic (Small Business)',
            price: 79900,
            features: { customBranding: true, apiAccess: false },
            limits: { maxStaff: 3, maxLocations: 1 },
          },
        }),
      },
      visit: { count: jest.fn().mockResolvedValue(0) },
      location: { findFirst: jest.fn().mockResolvedValue(null) },
    } as any;

    const service = new SubscriptionService(
      prismaMock,
      emailServiceMock,
      gatewayMock,
    );
    const sub: any = await service.getSubscription('t-1');

    expect(sub.effectiveFeatures.apiAccess).toBe(true);
    expect(sub.effectiveFeatures.customBranding).toBe(false);
    expect(sub.effectiveLimits.maxStaff).toBe(42);
    expect(sub.effectiveLimits.maxLocations).toBe(1);
  });

  it('counts the tickets of today on the clock of the business, as the limit does', async () => {
    jest.useFakeTimers({ now: new Date('2026-12-27T20:00:00Z') });
    const count = jest.fn().mockResolvedValue(0);
    const service = new SubscriptionService(
      {
        subscription: {
          findUnique: jest.fn().mockResolvedValue({
            id: 'sub-1',
            tenantId: 't-1',
            status: SubscriptionStatus.ACTIVE,
            plan: { id: 'plan-1', price: 79900, features: {}, limits: {} },
          }),
        },
        visit: { count },
        location: {
          findFirst: jest.fn().mockResolvedValue({ timezone: 'Asia/Kolkata' }),
        },
      } as any,
      emailServiceMock,
      gatewayMock,
    );
    await service.getSubscription('t-1');
    jest.useRealTimers();
    // 28 December has already begun in India.
    expect(JSON.stringify(count.mock.calls[0][0])).toContain(
      '2026-12-27T18:30:00.000Z',
    );
  });

  it('requireFeature enforces effectiveFeatures and respects customFeatures overrides', async () => {
    const prismaMock = {
      subscription: {
        findUnique: jest.fn().mockResolvedValue({
          id: 'sub-1',
          tenantId: 't-1',
          status: SubscriptionStatus.ACTIVE,
          metadata: {
            customFeatures: { crmWebhooks: true, whatsappChat: false },
          },
          plan: {
            id: 'plan-1',
            price: 79900,
            features: { crmWebhooks: false, whatsappChat: true },
            limits: {},
          },
        }),
      },
      visit: { count: jest.fn().mockResolvedValue(0) },
      location: { findFirst: jest.fn().mockResolvedValue(null) },
    } as any;

    const service = new SubscriptionService(
      prismaMock,
      emailServiceMock,
      gatewayMock,
    );

    await expect(
      service.requireFeature('t-1', 'crmWebhooks', 'CRM Webhooks'),
    ).resolves.toBeUndefined();
    await expect(
      service.requireFeature('t-1', 'whatsappChat', 'WhatsApp Chat'),
    ).rejects.toThrow(BillingException);
    await expect(
      service.requireFeature('t-1', 'apiAccess', 'API Access'),
    ).rejects.toThrow(BillingException);
  });

  it('checkLimit respects customLimits on TRIAL and does not treat complimentary ACTIVE plans as trial', async () => {
    const prismaMock = {
      subscription: {
        findUnique: jest
          .fn()
          // Call 1: Trial with custom dailyTicketCap: 100
          .mockResolvedValueOnce({
            id: 'sub-trial',
            tenantId: 't-trial',
            status: SubscriptionStatus.TRIAL,
            trialStartDate: new Date(),
            metadata: {
              customLimits: { dailyTicketCap: 100, trialTotalCap: 2000 },
            },
            plan: {
              id: 'p-t',
              type: 'TRIAL',
              price: 0,
              features: {},
              limits: { dailyTicketCap: 50 },
            },
          })
          // Call 2: Complimentary Growth (price 0 in metadata, ACTIVE)
          .mockResolvedValueOnce({
            id: 'sub-comp',
            tenantId: 't-comp',
            status: SubscriptionStatus.ACTIVE,
            metadata: { isFree: true },
            plan: {
              id: 'p-g',
              type: 'GROWTH',
              price: 0,
              maxVisits: 2500,
              features: {},
              limits: { dailyTicketCap: 2500 },
            },
          }),
      },
      visit: { count: jest.fn().mockResolvedValue(60) },
      location: { findFirst: jest.fn().mockResolvedValue(null) },
    } as any;

    const service = new SubscriptionService(
      prismaMock,
      emailServiceMock,
      gatewayMock,
    );

    // 60 visits today should pass with customLimits.dailyTicketCap=100 (previously hardcoded to 50!)
    await expect(
      service.checkLimit('t-trial', 'visits', 60),
    ).resolves.toBeUndefined();
    // 60 visits today on a complimentary Growth plan should pass (previously hit 50/day trial cap!)
    await expect(
      service.checkLimit('t-comp', 'visits', 60),
    ).resolves.toBeUndefined();
  });

  it('a booking counts against the day it is for', async () => {
    const count = jest.fn().mockResolvedValue(3);
    const service = new SubscriptionService(
      { visit: { count } } as any,
      emailServiceMock,
      gatewayMock,
    );
    const limit = jest.spyOn(service, 'checkLimit').mockResolvedValue();

    // 23:30 UTC on the 28th is the 29th in Johannesburg.
    await service.checkTickets(
      't1',
      'Africa/Johannesburg',
      new Date('2026-12-28T23:30:00Z'),
      2,
    );

    const day = {
      gte: new Date('2026-12-28T22:00:00Z'),
      lt: new Date('2026-12-29T22:00:00Z'),
    };
    expect(count.mock.calls[0][0].where).toEqual({
      tenantId: 't1',
      OR: [{ scheduledTime: day }, { scheduledTime: null, createdAt: day }],
    });
    expect(limit).toHaveBeenCalledWith('t1', 'visits', 5);
  });

  it('startFreeTrial clamps client trialDays to plan.trialDays', async () => {
    let createdData: any;
    const prismaMock = {
      plan: {
        findUnique: jest.fn().mockResolvedValue({
          id: 'p-trial',
          trialDays: 14,
          billingInterval: 'monthly',
        }),
      },
      subscription: {
        findUnique: jest.fn().mockResolvedValue(null),
        create: jest.fn().mockImplementation(({ data }) => {
          createdData = data;
          return Promise.resolve({ ...data, plan: { id: 'p-trial' } });
        }),
      },
    } as any;

    const service = new SubscriptionService(
      prismaMock,
      emailServiceMock,
      gatewayMock,
    );
    await service.startFreeTrial('t-1', 'p-trial', 9999);

    const diffDays = Math.round(
      (createdData.trialEndDate.getTime() -
        createdData.trialStartDate.getTime()) /
        86400000,
    );
    expect(diffDays).toBe(14);
  });

  it('has no direct way to create, upgrade or renew a plan without payment', () => {
    const methods = Object.getOwnPropertyNames(SubscriptionService.prototype);
    for (const gone of [
      'createSubscription',
      'upgradeSubscription',
      'renewSubscription',
    ]) {
      expect(methods).not.toContain(gone);
    }
  });

  it('a paid year is 365 days for lowercase yearly billingInterval', () => {
    const start = new Date('2026-01-01T00:00:00Z');
    expect(
      (addBillingPeriod(start, 'yearly').getTime() - start.getTime()) /
        86400000,
    ).toBe(365);
  });

  it('SubscriptionCron finalizes cancelAtPeriodEnd immediately instead of marking PAST_DUE', async () => {
    const cancelSubscription = jest.fn().mockResolvedValue(undefined);
    const updateMock = jest.fn().mockResolvedValue(undefined);
    const prismaMock = {
      subscription: {
        findMany: jest
          .fn()
          .mockResolvedValueOnce([
            {
              id: 's-cancel',
              tenantId: 't-cancel',
              cancelAtPeriodEnd: true,
              metadata: {},
            },
            {
              id: 's-pastdue',
              tenantId: 't-pastdue',
              cancelAtPeriodEnd: false,
              metadata: {},
            },
          ])
          .mockResolvedValueOnce([]),
        update: updateMock,
      },
    } as any;

    const cron = new SubscriptionCron(
      prismaMock,
      { cancelSubscription } as any,
      emailServiceMock,
      gatewayMock,
    );

    await cron.cancelExpiredSubscriptions();

    expect(cancelSubscription).toHaveBeenCalledWith('t-cancel', {
      immediate: true,
      reason: 'Scheduled cancellation at period end',
    });
    expect(updateMock).toHaveBeenCalledTimes(1);
    expect(updateMock).toHaveBeenCalledWith({
      where: { id: 's-pastdue' },
      data: { status: 'PAST_DUE' },
    });
  });

  it('UsageService.recordUsage swallows DB errors safely without breaking callers', async () => {
    const prismaMock = {
      tenantUsage: {
        findFirst: jest.fn().mockRejectedValue(new Error('db unavailable')),
      },
    } as any;
    const usageService = new UsageService(prismaMock);
    await expect(
      usageService.recordUsage('t-1', { apiCalls: 1 }),
    ).resolves.toBeNull();
  });
});
