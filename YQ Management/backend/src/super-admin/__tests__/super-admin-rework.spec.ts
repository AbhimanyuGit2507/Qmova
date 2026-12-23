import { BadRequestException, NotFoundException } from '@nestjs/common';
import {
  addCalendarMonths,
  computeNumericStats,
  detectTrialUsage,
  resolveIndustryMeta,
  resolveTenantCountry,
} from '../super-admin.taxonomy';
import { SuperAdminService } from '../super-admin.service';
import { SuperAdminAnalyticsService } from '../super-admin-analytics.service';

describe('SuperAdmin Taxonomy & Helpers', () => {
  it('resolves tenant country prioritizing operatingCountries, then dialing prefix, then timezone', () => {
    expect(
      resolveTenantCountry({
        operatingCountries: ['in'],
        whatsappPhone: '+27821234567',
        timezones: ['Africa/Johannesburg'],
      }),
    ).toEqual({ code: 'IN', name: 'India' });

    expect(
      resolveTenantCountry({
        operatingCountries: [],
        whatsappPhone: '+447700900123',
        timezones: [],
      }),
    ).toEqual({ code: 'GB', name: 'United Kingdom' });

    expect(
      resolveTenantCountry({
        operatingCountries: [],
        whatsappPhone: null,
        timezones: ['Asia/Dubai'],
      }),
    ).toEqual({ code: 'AE', name: 'United Arab Emirates' });
  });

  it('resolves canonical industry and sub-industry metadata for both subtypes and broad verticals', () => {
    expect(resolveIndustryMeta('dental_clinic')).toEqual({
      industryKey: 'healthcare',
      industryLabel: 'Healthcare & Medical Services',
      subIndustryKey: 'dental_clinic',
      subIndustryLabel: 'Dental Clinic',
    });

    expect(resolveIndustryMeta('hospital')).toEqual({
      industryKey: 'healthcare',
      industryLabel: 'Healthcare & Medical Services',
      subIndustryKey: 'hospital',
      subIndustryLabel: 'Clinic / Hospital',
    });
  });

  it('adds calendar months accurately across month-end boundaries', () => {
    const jan31 = new Date('2026-01-31T10:00:00.000Z');
    const plus1 = addCalendarMonths(jan31, 1);
    expect(plus1.getUTCFullYear()).toBe(2026);
    expect(plus1.getUTCMonth()).toBe(1);
    expect(plus1.getUTCDate()).toBe(28);

    const plus12 = addCalendarMonths(jan31, 12);
    expect(plus12.getUTCFullYear()).toBe(2027);
    expect(plus12.getUTCMonth()).toBe(0);
    expect(plus12.getUTCDate()).toBe(31);
  });

  it('detects prior trial usage from dates, metadata, and audit count', () => {
    expect(detectTrialUsage({ subscription: null, trialAuditCount: 0 })).toBe(
      false,
    );
    expect(detectTrialUsage({ subscription: null, trialAuditCount: 1 })).toBe(
      true,
    );
    expect(
      detectTrialUsage({
        subscription: {
          status: 'ACTIVE',
          trialStartDate: null,
          trialEndDate: null,
          metadata: { trialUsed: true },
          plan: { type: 'GROWTH' },
        },
      }),
    ).toBe(true);
    expect(
      detectTrialUsage({
        subscription: {
          status: 'CANCELLED',
          trialStartDate: new Date('2026-01-01T00:00:00Z'),
          trialEndDate: null,
          metadata: {},
          plan: { type: 'BASIC' },
        },
      }),
    ).toBe(true);
  });

  it('computes numeric distribution stats including median, mean, p95, and max', () => {
    expect(computeNumericStats([])).toEqual({
      count: 0,
      mean: 0,
      median: 0,
      p95: 0,
      max: 0,
      min: 0,
    });
    expect(computeNumericStats([10, 2, 6, 4])).toEqual({
      count: 4,
      mean: 5.5,
      median: 5,
      p95: 10,
      max: 10,
      min: 2,
    });
  });
});

describe('SuperAdminService Complimentary Plan Grants & Trial Protection', () => {
  const makePrismaMock = () => {
    const mock = basePrismaMock();
    return {
      ...mock,
      $transaction: jest.fn((run: (tx: unknown) => unknown) => run(mock)),
    };
  };

  const basePrismaMock = () => ({
    providerCancellation: { createMany: jest.fn() },
    tenant: { findUnique: jest.fn() },
    plan: { findUnique: jest.fn() },
    subscription: {
      findUnique: jest.fn(),
      findFirst: jest.fn(),
      upsert: jest.fn(),
      update: jest.fn(),
    },
    auditLog: { count: jest.fn().mockResolvedValue(0) },
    user: { findFirst: jest.fn().mockResolvedValue(null) },
  });

  const makeService = (prisma: any) =>
    new SuperAdminService(prisma, {
      sendSubscriptionAssignedEmail: jest.fn(),
      sendSubscriptionCancelledEmail: jest.fn(),
    } as any);

  it('rejects non-standard complimentary month durations like 2 or 24 months', async () => {
    const prisma = makePrismaMock();
    prisma.tenant.findUnique.mockResolvedValue({ id: 't1' });
    prisma.plan.findUnique.mockResolvedValue({
      id: 'p_growth',
      name: 'Growth',
      type: 'GROWTH',
      price: 179900,
      trialDays: 0,
      active: true,
    });
    prisma.subscription.findUnique.mockResolvedValue(null);

    const svc = makeService(prisma);
    await expect(
      svc.assignPlanToTenant('t1', 'p_growth', {
        durationMonths: 2,
        isComplimentary: true,
      }),
    ).rejects.toThrow(BadRequestException);
  });

  it('blocks granting a Trial plan when tenant has already used a trial', async () => {
    const prisma = makePrismaMock();
    prisma.tenant.findUnique.mockResolvedValue({ id: 't1' });
    prisma.plan.findUnique.mockResolvedValue({
      id: 'p_trial',
      name: 'Free Trial (14 Days)',
      type: 'TRIAL',
      price: 0,
      trialDays: 14,
      active: true,
    });
    prisma.subscription.findUnique.mockResolvedValue({
      id: 's1',
      status: 'CANCELLED',
      trialStartDate: new Date('2026-01-01T00:00:00Z'),
      trialEndDate: new Date('2026-01-15T00:00:00Z'),
      metadata: { trialUsed: true },
      plan: { type: 'GROWTH' },
    });

    const svc = makeService(prisma);
    await expect(
      svc.assignPlanToTenant('t1', 'p_trial', { isComplimentary: true }),
    ).rejects.toThrow(BadRequestException);
  });

  it('grants standard paid complimentary plan for 6 months and preserves trialUsed flag', async () => {
    const prisma = makePrismaMock();
    prisma.tenant.findUnique.mockResolvedValue({ id: 't1' });
    prisma.plan.findUnique.mockResolvedValue({
      id: 'p_growth',
      name: 'Growth',
      type: 'GROWTH',
      price: 179900,
      trialDays: 0,
      active: true,
    });
    const priorTrialDate = new Date('2026-02-01T00:00:00Z');
    prisma.subscription.findUnique.mockResolvedValue({
      id: 's1',
      status: 'EXPIRED',
      trialStartDate: priorTrialDate,
      trialEndDate: new Date('2026-02-15T00:00:00Z'),
      metadata: {},
      plan: { type: 'TRIAL' },
    });
    prisma.subscription.upsert.mockImplementation(({ update }: any) => ({
      id: 's1',
      ...update,
      plan: { id: 'p_growth', name: 'Growth', type: 'GROWTH' },
    }));

    const svc = makeService(prisma);
    const out = await svc.assignPlanToTenant('t1', 'p_growth', {
      durationMonths: 6,
      isComplimentary: true,
      reason: 'Partner grant',
    });

    expect(out.hasUsedTrial).toBe(true);
    expect(out.durationMonths).toBe(6);
    expect(prisma.subscription.upsert).toHaveBeenCalledWith(
      expect.objectContaining({
        update: expect.objectContaining({
          status: 'ACTIVE',
          trialStartDate: priorTrialDate,
          metadata: expect.objectContaining({
            trialUsed: true,
            isComplimentary: true,
            durationMonths: 6,
          }),
        }),
      }),
    );
  });

  it('rejects non-standard extension durations when extending by months', async () => {
    const prisma = makePrismaMock();
    prisma.subscription.findUnique.mockResolvedValue({
      id: 's1',
      tenantId: 't1',
      currentPeriodEnd: new Date('2026-08-01T00:00:00Z'),
    });
    const svc = makeService(prisma);
    await expect(svc.extendSubscription('t1', { months: 5 })).rejects.toThrow(
      BadRequestException,
    );
  });

  const paidByCard = {
    id: 's1',
    tenantId: 't1',
    status: 'ACTIVE',
    currentPeriodEnd: new Date('2027-01-01T00:00:00Z'),
    metadata: { provider: 'STRIPE', stripeSubscriptionId: 'sub_1' },
    plan: { name: 'Growth', type: 'GROWTH' },
  };

  it('stops the card when an admin cancels a plan', async () => {
    const prisma = makePrismaMock();
    prisma.subscription.findFirst.mockResolvedValue(paidByCard);
    await makeService(prisma).cancelTenantPlan('t1');
    expect(prisma.providerCancellation.createMany).toHaveBeenCalledWith(
      expect.objectContaining({
        data: [
          expect.objectContaining({
            provider: 'STRIPE',
            providerSubscriptionId: 'sub_1',
          }),
        ],
      }),
    );
  });

  it('stops the card when an admin grants a plan', async () => {
    const prisma = makePrismaMock();
    prisma.tenant.findUnique.mockResolvedValue({ id: 't1' });
    prisma.plan.findUnique.mockResolvedValue({
      id: 'p_pro',
      name: 'Pro',
      type: 'PRO',
      price: 1,
      active: true,
    });
    prisma.subscription.findUnique.mockResolvedValue(paidByCard);
    await makeService(prisma).assignPlanToTenant('t1', 'p_pro', {
      durationMonths: 1,
    });
    expect(prisma.providerCancellation.createMany).toHaveBeenCalledTimes(1);
  });

  it('refuses to extend a plan whose card keeps charging', async () => {
    const prisma = makePrismaMock();
    prisma.subscription.findUnique.mockResolvedValue(paidByCard);
    await expect(
      makeService(prisma).extendSubscription('t1', { months: 1 }),
    ).rejects.toThrow(/pays by card/);
    expect(prisma.subscription.update).not.toHaveBeenCalled();
  });

  it('throws NotFoundException when extending non-existent subscription', async () => {
    const prisma = makePrismaMock();
    prisma.subscription.findUnique.mockResolvedValue(null);
    const svc = makeService(prisma);
    await expect(svc.extendSubscription('t1', { months: 1 })).rejects.toThrow(
      NotFoundException,
    );
  });
});

describe('SuperAdminAnalyticsService Deep Telemetry & Economics', () => {
  it('computes wait stats, customer traffic vs staff ops, WA ratios, and unit economics', async () => {
    const now = new Date();
    const tCreated = new Date(now.getTime() - 40 * 24 * 60 * 60 * 1000);
    const prisma = {
      tenant: {
        findMany: jest.fn().mockResolvedValue([
          {
            id: 't_za',
            name: 'Jozi Clinic',
            subdomain: 'jozi',
            businessType: 'gp_clinic',
            operatingCountries: ['ZA'],
            whatsappPhone: '+27820001111',
            whatsappConnected: true,
            createdAt: tCreated,
            locations: [{ timezone: 'Africa/Johannesburg' }],
            subscriptions: {
              status: 'ACTIVE',
              planId: 'p1',
              billingInterval: 'monthly',
              plan: {
                id: 'p1',
                name: 'Growth',
                type: 'GROWTH',
                price: 179900,
                annualPrice: 1799900,
                currency: 'ZAR',
              },
            },
            _count: { staffMembers: 2, users: 2 },
          },
        ]),
      },
      visit: {
        findMany: jest.fn().mockResolvedValue([
          {
            id: 'v1',
            tenantId: 't_za',
            source: 'WHATSAPP',
            serviceId: 'srv1',
            assignedStaffId: 'st1',
            operatorId: null,
            customerId: 'c1',
            currentState: 'COMPLETED',
            slaStatus: 'ON_TIME',
            createdAt: now,
            actualArrival: now,
            checkInTime: now,
            waitingStart: now,
            serviceStart: new Date(now.getTime() + 12 * 60000),
            completedAt: new Date(now.getTime() + 20 * 60000),
          },
          {
            id: 'v2',
            tenantId: 't_za',
            source: 'RECEPTION',
            serviceId: 'srv1',
            assignedStaffId: 'st1',
            operatorId: null,
            customerId: 'c2',
            currentState: 'COMPLETED',
            slaStatus: 'BREACHED',
            createdAt: now,
            actualArrival: now,
            checkInTime: now,
            waitingStart: now,
            serviceStart: new Date(now.getTime() + 30 * 60000),
            completedAt: new Date(now.getTime() + 45 * 60000),
          },
        ]),
      },
      appointment: { findMany: jest.fn().mockResolvedValue([]) },
      notificationLog: {
        findMany: jest.fn().mockResolvedValue([
          {
            tenantId: 't_za',
            ticketId: 'v1',
            channel: 'WHATSAPP_META',
            status: 'DELIVERED',
            estimatedCostUsd: 0.0095,
            createdAt: now,
          },
          {
            tenantId: 't_za',
            ticketId: 'v1',
            channel: 'WHATSAPP_META',
            status: 'DELIVERED',
            estimatedCostUsd: 0.0095,
            createdAt: now,
          },
          {
            tenantId: 't_za',
            ticketId: 'v2',
            channel: 'EMAIL',
            status: 'SENT',
            estimatedCostUsd: 0.0001,
            createdAt: now,
          },
        ]),
      },
      transaction: {
        findMany: jest.fn().mockResolvedValue([
          {
            tenantId: 't_za',
            amount: 179900,
            currency: 'ZAR',
            createdAt: now,
          },
        ]),
      },
      invoice: { findMany: jest.fn().mockResolvedValue([]) },
      copilotMessage: {
        findMany: jest.fn().mockResolvedValue([
          {
            inputTokens: 1000,
            outputTokens: 500,
            estimatedCostUsd: 0.002,
            createdAt: now,
            thread: { tenantId: 't_za' },
          },
        ]),
      },
      service: {
        findMany: jest
          .fn()
          .mockResolvedValue([
            { id: 'srv1', name: 'GP Consultation', tenantId: 't_za' },
          ]),
      },
      staff: {
        findMany: jest
          .fn()
          .mockResolvedValue([
            { id: 'st1', tenantId: 't_za', status: 'ACTIVE' },
          ]),
      },
    };

    const analytics = new SuperAdminAnalyticsService(prisma as any);
    const res = await analytics.getDeepAnalytics({});

    expect(res.overview.totalVisits).toBe(2);
    expect(res.overview.customerSideVisits).toBe(1);
    expect(res.overview.staffSideVisits).toBe(1);
    expect(res.waitTimes.global.mean).toBe(21);
    expect(res.waitTimes.global.max).toBe(30);
    expect(res.messaging.totalWhatsappMessages).toBe(2);
    expect(res.messaging.waMessagesPerTicket.mean).toBe(2);
    expect(res.economics.revenueTotalMajor).toBe(1799);
    expect(res.economics.spendTotalUsd).toBeCloseTo(0.0211, 4);
    expect(res.segments.byCountry[0].key).toBe('ZA');
  });
});
