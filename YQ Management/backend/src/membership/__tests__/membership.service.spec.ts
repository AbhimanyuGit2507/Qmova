import {
  BadRequestException,
  ForbiddenException,
  NotFoundException,
} from '@nestjs/common';
import { MembershipService } from '../membership.service';

const TENANT = 't1';

function member(over: Record<string, unknown> = {}) {
  return {
    id: 'm1',
    userId: 'u1',
    tenantId: TENANT,
    role: 'MANAGER',
    scope: 'SELECTED',
    locationIds: ['a'],
    serviceIds: [],
    status: 'ACTIVE',
    invitedBy: null,
    createdAt: new Date('2026-01-01'),
    user: { id: 'u1', email: 'x@y.z', name: 'X', phone: null },
    ...over,
  };
}

function build(
  target: any,
  opts: { owners?: number; locations?: string[] } = {},
) {
  const known = opts.locations ?? ['a', 'b'];
  const prisma: any = {
    membership: {
      findFirst: jest.fn().mockResolvedValue(target),
      findUnique: jest.fn(),
      findMany: jest.fn().mockResolvedValue([]),
      count: jest.fn().mockResolvedValue(opts.owners ?? 1),
      update: jest
        .fn()
        .mockImplementation(({ data }) =>
          Promise.resolve({ ...target, ...data }),
        ),
      createMany: jest.fn(),
    },
    user: {
      findMany: jest.fn().mockResolvedValue([]),
      update: jest.fn().mockResolvedValue({ id: target?.userId }),
      delete: jest.fn().mockResolvedValue({}),
    },
    staff: { deleteMany: jest.fn().mockResolvedValue({}) },
    location: {
      findMany: jest
        .fn()
        .mockImplementation(({ where }) =>
          Promise.resolve(
            known
              .filter((id) => where.id.in.includes(id))
              .map((id) => ({ id })),
          ),
        ),
    },
    $transaction: jest.fn((ops: Promise<unknown>[]) => Promise.all(ops)),
  };
  const audit: any = { log: jest.fn().mockResolvedValue(undefined) };
  const redis: any = { client: { set: jest.fn().mockResolvedValue('OK') } };
  return {
    prisma,
    audit,
    redis,
    service: new MembershipService(prisma, audit, redis),
  };
}

const owner = { userId: 'actor', role: 'OWNER', tenantId: TENANT };
const admin = { userId: 'actor', role: 'ADMIN', tenantId: TENANT };

describe('MembershipService last-owner protection', () => {
  const ownerRow = member({
    role: 'OWNER',
    scope: 'ALL_BRANCHES',
    locationIds: [],
  });

  it('refuses to demote the only owner', async () => {
    const { service, prisma } = build(ownerRow, { owners: 1 });
    await expect(
      service.update(TENANT, 'm1', { role: 'MANAGER' }, owner),
    ).rejects.toThrow(BadRequestException);
    expect(prisma.$transaction).not.toHaveBeenCalled();
  });

  it('allows demoting an owner when another active owner exists', async () => {
    const { service, audit } = build(ownerRow, { owners: 2 });
    await expect(
      service.update(
        TENANT,
        'm1',
        { role: 'MANAGER', scope: 'SELECTED', locationIds: ['a'] },
        owner,
      ),
    ).resolves.toMatchObject({ role: 'MANAGER' });
    expect(audit.log).toHaveBeenCalledWith(
      'actor',
      TENANT,
      null,
      'MEMBERSHIP_ROLE_CHANGED',
      'Membership',
      'm1',
      null,
      null,
      null,
      null,
      expect.objectContaining({ memberUserId: 'u1' }),
    );
  });

  it('refuses to suspend or remove the only owner', async () => {
    const a = build(ownerRow, { owners: 1 });
    await expect(a.service.suspend(TENANT, 'm1', owner)).rejects.toThrow(
      BadRequestException,
    );
    const b = build(ownerRow, { owners: 1 });
    await expect(b.service.remove(TENANT, 'm1', owner)).rejects.toThrow(
      BadRequestException,
    );
    expect(b.prisma.user.delete).not.toHaveBeenCalled();
  });

  it('does not block a role change that keeps the owner an owner', async () => {
    const { service } = build(ownerRow, { owners: 1 });
    await expect(
      service.update(TENANT, 'm1', { role: 'OWNER' }, owner),
    ).resolves.toMatchObject({ role: 'OWNER' });
  });
});

describe('MembershipService permissions and validation', () => {
  it('stops an admin from touching or creating owners', async () => {
    const owned = member({
      role: 'OWNER',
      scope: 'ALL_BRANCHES',
      locationIds: [],
    });
    const a = build(owned, { owners: 2 });
    await expect(
      a.service.update(TENANT, 'm1', { role: 'MANAGER' }, admin),
    ).rejects.toThrow(ForbiddenException);
    const b = build(member(), { owners: 2 });
    await expect(
      b.service.update(TENANT, 'm1', { role: 'OWNER' }, admin),
    ).rejects.toThrow(ForbiddenException);
  });

  it('404s for a membership of another tenant', async () => {
    const { service } = build(null);
    await expect(
      service.update(TENANT, 'nope', { role: 'STAFF' }, owner),
    ).rejects.toThrow(NotFoundException);
  });

  it('requires at least one branch for SELECTED and rejects unknown branches', async () => {
    const a = build(member());
    await expect(
      a.service.update(
        TENANT,
        'm1',
        { scope: 'SELECTED', locationIds: [] },
        owner,
      ),
    ).rejects.toThrow(BadRequestException);
    const b = build(member());
    await expect(
      b.service.update(TENANT, 'm1', { locationIds: ['ghost'] }, owner),
    ).rejects.toThrow(BadRequestException);
  });

  it('forces ALL_BRANCHES for admin roles and mirrors the legacy columns', async () => {
    const { service, prisma } = build(member());
    await service.update(
      TENANT,
      'm1',
      { role: 'ADMIN', scope: 'SELECTED', locationIds: ['a'] },
      owner,
    );
    expect(prisma.membership.update).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          role: 'ADMIN',
          scope: 'ALL_BRANCHES',
          locationIds: [],
        }),
      }),
    );
    expect(prisma.user.update).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          role: 'ADMIN',
          allowedLocationIds: [],
        }),
      }),
    );
  });

  it('cannot suspend or remove yourself', async () => {
    const self = member({ userId: 'actor' });
    const a = build(self);
    await expect(a.service.suspend(TENANT, 'm1', owner)).rejects.toThrow(
      BadRequestException,
    );
    const b = build(self);
    await expect(b.service.remove(TENANT, 'm1', owner)).rejects.toThrow(
      BadRequestException,
    );
  });

  it('suspends, reactivates and removes a normal member with audit entries', async () => {
    const s = build(member());
    await expect(s.service.suspend(TENANT, 'm1', owner)).resolves.toMatchObject(
      { status: 'SUSPENDED' },
    );
    const r = build(member({ status: 'SUSPENDED' }));
    await expect(
      r.service.reactivate(TENANT, 'm1', owner),
    ).resolves.toMatchObject({ status: 'ACTIVE' });
    const d = build(member());
    await expect(d.service.remove(TENANT, 'm1', owner)).resolves.toEqual({
      success: true,
    });
    expect(d.prisma.user.delete).toHaveBeenCalledWith({ where: { id: 'u1' } });
    expect(d.redis.client.set).toHaveBeenCalled();
    expect(d.audit.log).toHaveBeenCalledWith(
      'actor',
      TENANT,
      null,
      'MEMBERSHIP_REMOVED',
      'Membership',
      'm1',
      null,
      null,
      null,
      null,
      expect.any(Object),
    );
  });

  it('turns a failed delete into a friendly error', async () => {
    const { service, prisma } = build(member());
    prisma.user.delete.mockRejectedValue(new Error('fk'));
    await expect(service.remove(TENANT, 'm1', owner)).rejects.toThrow(
      BadRequestException,
    );
  });
});

describe('MembershipService.list', () => {
  it('backfills users without a membership, then lists with isSelf', async () => {
    const { service, prisma } = build(null);
    prisma.user.findMany.mockResolvedValue([
      {
        id: 'u9',
        role: 'MANAGER',
        allowedLocationIds: ['a'],
        allowedServiceIds: [],
      },
      {
        id: 'u8',
        role: 'OWNER',
        allowedLocationIds: ['a'],
        allowedServiceIds: [],
      },
    ]);
    prisma.membership.findMany.mockResolvedValue([member({ userId: 'actor' })]);
    const out = await service.list(TENANT, { userId: 'actor' });
    const data = prisma.membership.createMany.mock.calls[0][0].data;
    expect(data).toEqual([
      expect.objectContaining({
        userId: 'u9',
        scope: 'SELECTED',
        locationIds: ['a'],
      }),
      expect.objectContaining({
        userId: 'u8',
        scope: 'ALL_BRANCHES',
        locationIds: [],
      }),
    ]);
    expect(out[0].isSelf).toBe(true);
  });
});
