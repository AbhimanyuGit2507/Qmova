import { BadRequestException, NotFoundException } from '@nestjs/common';
import {
  assertPolicyInput,
  CancellationPolicyService,
} from '../cancellation-policy.service';

const row = (over: Record<string, unknown> = {}) => ({
  id: 'p',
  serviceId: null,
  freeCancelWindowHours: 24,
  lateCancelFeeType: 'PERCENT',
  lateCancelFeeValue: 50,
  noShowFeeType: 'PERCENT',
  noShowFeeValue: 100,
  depositPercent: 0,
  isActive: true,
  updatedAt: new Date(),
  ...over,
});

function build() {
  const prisma: any = {
    cancellationPolicy: {
      findFirst: jest.fn(),
      findFirstOrThrow: jest.fn(),
      findMany: jest.fn(),
      create: jest.fn(),
      update: jest.fn(),
      deleteMany: jest.fn(),
    },
    service: { findFirst: jest.fn() },
  };
  return { prisma, service: new CancellationPolicyService(prisma) };
}

describe('assertPolicyInput', () => {
  it('accepts sensible values', () => {
    expect(() =>
      assertPolicyInput({
        freeCancelWindowHours: 24,
        lateCancelFeeType: 'PERCENT',
        lateCancelFeeValue: 100,
        noShowFeeType: 'FIXED',
        noShowFeeValue: 5_000,
        depositPercent: 30,
      }),
    ).not.toThrow();
  });

  it.each([
    [{ freeCancelWindowHours: -1 }],
    [{ freeCancelWindowHours: 1.5 }],
    [{ freeCancelWindowHours: 100_000 }],
    [{ lateCancelFeeType: 'PERCENT', lateCancelFeeValue: 101 }],
    [{ noShowFeeType: 'PERCENT', noShowFeeValue: 150 }],
    [{ lateCancelFeeType: 'FIXED', lateCancelFeeValue: 12.5 }],
    [{ noShowFeeType: 'FIXED', noShowFeeValue: -1 }],
    [{ depositPercent: 101 }],
    [{ depositPercent: 12.5 }],
  ] as const)('rejects %j', (input) => {
    expect(() => assertPolicyInput(input as any)).toThrow(BadRequestException);
  });
});

describe('CancellationPolicyService.resolve', () => {
  it('uses the per-service override over the business default', async () => {
    const { service, prisma } = build();
    prisma.cancellationPolicy.findFirst.mockResolvedValueOnce(
      row({ id: 'override', serviceId: 's1', freeCancelWindowHours: 2 }),
    );
    const p = await service.resolve('t1', 's1');
    expect(p?.id).toBe('override');
    expect(prisma.cancellationPolicy.findFirst).toHaveBeenCalledTimes(1);
  });

  it('falls back to the business default', async () => {
    const { service, prisma } = build();
    prisma.cancellationPolicy.findFirst
      .mockResolvedValueOnce(null)
      .mockResolvedValueOnce(row({ id: 'default' }));
    expect((await service.resolve('t1', 's1'))?.id).toBe('default');
    expect(prisma.cancellationPolicy.findFirst).toHaveBeenLastCalledWith(
      expect.objectContaining({ where: { tenantId: 't1', serviceId: null } }),
    );
  });

  it('an inactive override makes the service fee-free even if a default exists', async () => {
    const { service, prisma } = build();
    prisma.cancellationPolicy.findFirst.mockResolvedValueOnce(
      row({ serviceId: 's1', isActive: false }),
    );
    expect(await service.resolve('t1', 's1')).toBeNull();
    expect(prisma.cancellationPolicy.findFirst).toHaveBeenCalledTimes(1);
  });

  it('is null when nothing is configured or the default is switched off', async () => {
    const { service, prisma } = build();
    prisma.cancellationPolicy.findFirst.mockResolvedValue(null);
    expect(await service.resolve('t1', 's1')).toBeNull();

    prisma.cancellationPolicy.findFirst
      .mockResolvedValueOnce(null)
      .mockResolvedValueOnce(row({ isActive: false }));
    expect(await service.resolve('t1', 's1')).toBeNull();
  });
});

describe('CancellationPolicyService.upsert', () => {
  it('creates the default when none exists', async () => {
    const { service, prisma } = build();
    prisma.cancellationPolicy.findFirst.mockResolvedValue(null);
    prisma.cancellationPolicy.create.mockResolvedValue(row());
    await service.upsert('t1', null, { freeCancelWindowHours: 12 });
    expect(prisma.cancellationPolicy.create.mock.calls[0][0].data).toEqual({
      freeCancelWindowHours: 12,
      tenantId: 't1',
      serviceId: null,
    });
  });

  it('updates the existing row', async () => {
    const { service, prisma } = build();
    prisma.cancellationPolicy.findFirst.mockResolvedValue(row());
    prisma.cancellationPolicy.update.mockResolvedValue(row());
    await service.upsert('t1', null, { depositPercent: 20 });
    expect(prisma.cancellationPolicy.update).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: 'p' },
        data: { depositPercent: 20 },
      }),
    );
  });

  it('rejects a service from another business', async () => {
    const { service, prisma } = build();
    prisma.service.findFirst.mockResolvedValue(null);
    await expect(
      service.upsert('t1', 'foreign', { depositPercent: 10 }),
    ).rejects.toThrow('Service not found');
    expect(prisma.service.findFirst).toHaveBeenCalledWith(
      expect.objectContaining({ where: { id: 'foreign', tenantId: 't1' } }),
    );
  });

  it('refuses to switch a stored fixed amount to percent when it exceeds 100', async () => {
    const { service, prisma } = build();
    prisma.cancellationPolicy.findFirst.mockResolvedValue(
      row({ lateCancelFeeType: 'FIXED', lateCancelFeeValue: 2500 }),
    );
    await expect(
      service.upsert('t1', null, { lateCancelFeeType: 'PERCENT' }),
    ).rejects.toThrow(BadRequestException);
    expect(prisma.cancellationPolicy.update).not.toHaveBeenCalled();
  });

  it('recovers from a concurrent create of the default', async () => {
    const { service, prisma } = build();
    prisma.cancellationPolicy.findFirst.mockResolvedValue(null);
    prisma.cancellationPolicy.create.mockRejectedValue({ code: 'P2002' });
    prisma.cancellationPolicy.findFirstOrThrow.mockResolvedValue({ id: 'won' });
    prisma.cancellationPolicy.update.mockResolvedValue(row({ id: 'won' }));
    const r = await service.upsert('t1', null, { depositPercent: 5 });
    expect(r.id).toBe('won');
  });
});

describe('CancellationPolicyService.removeOverride', () => {
  it('is scoped to the tenant and 404s when there is nothing to remove', async () => {
    const { service, prisma } = build();
    prisma.cancellationPolicy.deleteMany.mockResolvedValue({ count: 0 });
    await expect(service.removeOverride('t1', 's1')).rejects.toThrow(
      NotFoundException,
    );
    expect(prisma.cancellationPolicy.deleteMany).toHaveBeenCalledWith({
      where: { tenantId: 't1', serviceId: 's1' },
    });
  });
});
