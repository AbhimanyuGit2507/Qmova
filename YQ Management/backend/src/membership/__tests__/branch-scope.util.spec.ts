import { ForbiddenException } from '@nestjs/common';
import {
  assertLocationAllowed,
  getBranchScope,
  resolveBranchScope,
  resolveLocationFilter,
  scopeWhere,
} from '../branch-scope.util';
import { membershipFromUser } from '../membership-sync.util';

const selected = (locationIds: string[], status: any = 'ACTIVE') => ({
  scope: 'SELECTED' as const,
  locationIds,
  serviceIds: [],
  status,
});

describe('resolveBranchScope', () => {
  it('gives owners and admins every branch whatever their record says', () => {
    for (const role of ['OWNER', 'ADMIN', 'SUPER_ADMIN']) {
      const s = resolveBranchScope({
        role,
        allowedLocationIds: ['a'],
        membership: selected(['a']),
      });
      expect(s.all).toBe(true);
    }
  });

  it('prefers the membership over the legacy columns', () => {
    const s = resolveBranchScope({
      role: 'MANAGER',
      allowedLocationIds: ['legacy'],
      membership: selected(['a', 'b', 'a']),
    });
    expect(s).toMatchObject({
      all: false,
      locationIds: ['a', 'b'],
      source: 'membership',
    });
  });

  it('honours ALL_BRANCHES on a membership even if legacy columns list branches', () => {
    const s = resolveBranchScope({
      role: 'MANAGER',
      allowedLocationIds: ['legacy'],
      membership: {
        scope: 'ALL_BRANCHES',
        locationIds: [],
        status: 'ACTIVE',
      },
    });
    expect(s.all).toBe(true);
  });

  it('fails closed for an empty SELECTED list and for suspended members', () => {
    expect(
      resolveBranchScope({ role: 'MANAGER', membership: selected([]) }),
    ).toMatchObject({ all: false, locationIds: [] });
    expect(
      resolveBranchScope({
        role: 'MANAGER',
        membership: {
          scope: 'ALL_BRANCHES',
          locationIds: [],
          status: 'SUSPENDED',
        },
      }),
    ).toMatchObject({ all: false, locationIds: [] });
  });

  it('falls back to the legacy columns without a membership', () => {
    expect(
      resolveBranchScope({ role: 'MANAGER', allowedLocationIds: ['x'] }),
    ).toMatchObject({ all: false, locationIds: ['x'], source: 'legacy' });
    expect(
      resolveBranchScope({ role: 'STAFF', allowedLocationIds: [] }).all,
    ).toBe(true);
  });
});

describe('getBranchScope', () => {
  it('uses the strategy-resolved scope when present, else the legacy fields', () => {
    const resolved = {
      all: false,
      locationIds: ['z'],
      serviceIds: [],
      source: 'membership' as const,
    };
    expect(getBranchScope({ role: 'MANAGER', branchScope: resolved })).toBe(
      resolved,
    );
    expect(
      getBranchScope({ role: 'MANAGER', allowedLocationIds: ['q'] })
        .locationIds,
    ).toEqual(['q']);
  });

  it('denies everything for a missing user', () => {
    expect(getBranchScope(undefined)).toMatchObject({
      all: false,
      locationIds: [],
    });
  });
});

describe('scopeWhere', () => {
  const manager = {
    role: 'MANAGER',
    branchScope: {
      all: false,
      locationIds: ['a', 'b'],
      serviceIds: [],
      source: 'membership' as const,
    },
  };

  it('leaves unrestricted callers untouched', () => {
    const where = { tenantId: 't' };
    expect(scopeWhere({ role: 'OWNER' }, where)).toBe(where);
  });

  it('injects the allowed branches', () => {
    expect(scopeWhere(manager, { tenantId: 't' })).toEqual({
      tenantId: 't',
      locationId: { in: ['a', 'b'] },
    });
  });

  it('keeps an explicit branch that is allowed and blanks one that is not', () => {
    expect(scopeWhere(manager, { locationId: 'a' }).locationId).toEqual({
      in: ['a'],
    });
    expect(scopeWhere(manager, { locationId: 'zzz' }).locationId).toEqual({
      in: [],
    });
  });

  it('intersects an existing in-list', () => {
    expect(
      scopeWhere(manager, { locationId: { in: ['a', 'c'] } }).locationId,
    ).toEqual({ in: ['a'] });
  });

  it('ANDs the scope onto other filter shapes and does not mutate the input', () => {
    const where = { locationId: { not: 'a' }, AND: [{ x: 1 }] };
    const out = scopeWhere(manager, where) as any;
    expect(out.AND).toEqual([{ x: 1 }, { locationId: { in: ['a', 'b'] } }]);
    expect(where.AND).toHaveLength(1);
  });

  it('supports another column name', () => {
    expect(scopeWhere(manager, {}, 'id')).toEqual({ id: { in: ['a', 'b'] } });
  });
});

describe('assertLocationAllowed / resolveLocationFilter', () => {
  const manager = { role: 'MANAGER', allowedLocationIds: ['a'] };

  it('throws 403 outside the scope and passes inside / for all', () => {
    expect(() => assertLocationAllowed(manager, 'b')).toThrow(
      ForbiddenException,
    );
    expect(() => assertLocationAllowed(manager, 'a')).not.toThrow();
    expect(() => assertLocationAllowed(manager, 'all')).not.toThrow();
    expect(() => assertLocationAllowed(manager, undefined)).not.toThrow();
  });

  it('turns "all" into the allowed list for restricted callers only', () => {
    expect(resolveLocationFilter(manager, 'all')).toEqual({
      locationIds: ['a'],
    });
    expect(resolveLocationFilter(manager, 'a')).toEqual({ locationId: 'a' });
    expect(resolveLocationFilter({ role: 'OWNER' }, undefined)).toEqual({});
    expect(() => resolveLocationFilter(manager, 'b')).toThrow(
      ForbiddenException,
    );
  });
});

describe('membershipFromUser (backfill / sync shape)', () => {
  it('maps owners/admins to all branches and others by their location list', () => {
    expect(
      membershipFromUser({
        id: 'u',
        tenantId: 't',
        role: 'OWNER',
        allowedLocationIds: ['a'],
      }),
    ).toMatchObject({ scope: 'ALL_BRANCHES', locationIds: [] });
    expect(
      membershipFromUser({
        id: 'u',
        tenantId: 't',
        role: 'MANAGER',
        allowedLocationIds: ['a', 'a', 'b'],
      }),
    ).toMatchObject({ scope: 'SELECTED', locationIds: ['a', 'b'] });
    expect(
      membershipFromUser({
        id: 'u',
        tenantId: 't',
        role: 'STAFF',
        allowedLocationIds: [],
      }),
    ).toMatchObject({ scope: 'ALL_BRANCHES' });
  });
});
