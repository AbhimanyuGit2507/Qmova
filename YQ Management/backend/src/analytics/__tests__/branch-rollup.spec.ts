import { ForbiddenException } from '@nestjs/common';
import {
  BranchRollupService,
  RollupRow,
  resolveRollupRange,
  shapeRollup,
} from '../branch-rollup.service';

const row = (locationId: string, over: Partial<RollupRow> = {}): RollupRow => ({
  locationId,
  visits: 0,
  scheduled: 0,
  completed: 0,
  noShows: 0,
  cancelled: 0,
  waitSecs: 0,
  waitCount: 0,
  serviceSecs: 0,
  serviceCount: 0,
  ratingSum: 0,
  ratingCount: 0,
  ...over,
});

describe('shapeRollup', () => {
  const locations = [
    { id: 'a', name: 'Alpha' },
    { id: 'b', name: 'Beta' },
    { id: 'c', name: 'Gamma' },
  ];

  it('computes branch KPIs, includes empty branches and sorts busiest first', () => {
    const { branches } = shapeRollup(locations, [
      row('a', {
        visits: 10,
        completed: 8,
        noShows: 1,
        waitSecs: 6000,
        waitCount: 10,
        serviceSecs: 4800,
        serviceCount: 8,
        ratingSum: 36,
        ratingCount: 8,
      }),
      row('b', { visits: 30, completed: 30 }),
    ]);
    expect(branches.map((b) => b.locationId)).toEqual(['b', 'a', 'c']);
    const a = branches.find((b) => b.locationId === 'a')!;
    expect(a).toMatchObject({
      name: 'Alpha',
      noShowRate: 0.1,
      completionRate: 0.8,
      avgWaitMins: 10,
      avgServiceMins: 10,
      rating: 4.5,
      ratingCount: 8,
      visitShare: 0.25,
    });
    const c = branches.find((b) => b.locationId === 'c')!;
    expect(c).toMatchObject({
      visits: 0,
      noShowRate: 0,
      avgWaitMins: 0,
      rating: null,
      visitShare: 0,
    });
  });

  it('weights the organisation total by counts, not by averaging branch averages', () => {
    const { total } = shapeRollup(locations, [
      // 1 visit waiting 60 min, 9 visits waiting 0 min -> 6 min overall
      row('a', {
        visits: 1,
        waitSecs: 3600,
        waitCount: 1,
        ratingSum: 1,
        ratingCount: 1,
      }),
      row('b', {
        visits: 9,
        waitSecs: 0,
        waitCount: 9,
        ratingSum: 45,
        ratingCount: 9,
      }),
    ]);
    expect(total.visits).toBe(10);
    expect(total.avgWaitMins).toBe(6);
    expect(total.rating).toBe(4.6);
  });

  it('ignores rows for locations that are not in the list (out of scope)', () => {
    const { branches, total } = shapeRollup(
      [{ id: 'a', name: 'Alpha' }],
      [row('a', { visits: 2 }), row('zzz', { visits: 99 })],
    );
    expect(branches).toHaveLength(1);
    expect(total.visits).toBe(2);
  });

  it('handles no data at all', () => {
    expect(shapeRollup([], []).total).toMatchObject({
      visits: 0,
      noShowRate: 0,
      rating: null,
    });
  });
});

describe('resolveRollupRange', () => {
  const now = new Date('2026-12-05T10:00:00Z');

  it('resolves today in the caller timezone', () => {
    const { start, end } = resolveRollupRange(
      'today',
      'UTC',
      undefined,
      undefined,
      now,
    );
    expect(start.toISOString()).toBe('2026-12-05T00:00:00.000Z');
    expect(end.toISOString()).toBe('2026-12-05T23:59:59.999Z');
  });

  it('spans 7 days and honours explicit dates', () => {
    expect(
      resolveRollupRange(
        '7d',
        'UTC',
        undefined,
        undefined,
        now,
      ).start.toISOString(),
    ).toBe('2026-11-29T00:00:00.000Z');
    const r = resolveRollupRange(
      'today',
      'UTC',
      '2026-11-01',
      '2026-11-03',
      now,
    );
    expect(r.start.toISOString()).toBe('2026-11-01T00:00:00.000Z');
    expect(r.end.toISOString()).toBe('2026-11-03T23:59:59.999Z');
  });
});

describe('BranchRollupService', () => {
  function build(redisHit?: string) {
    const prisma: any = {
      location: {
        findMany: jest.fn().mockImplementation(({ where }) => {
          const all = [
            { id: 'a', name: 'Alpha' },
            { id: 'b', name: 'Beta' },
            { id: 'c', name: 'Gamma' },
          ];
          return Promise.resolve(
            where.id ? all.filter((l) => where.id.in.includes(l.id)) : all,
          );
        }),
      },
      $queryRaw: jest.fn().mockResolvedValue([
        {
          locationId: 'a',
          visits: 4,
          scheduled: 1,
          completed: 3,
          no_shows: 1,
          cancelled: 0,
          wait_secs: 1200,
          wait_count: 4,
          service_secs: 1800,
          service_count: 3,
          rating_sum: 12,
          rating_count: 3,
        },
      ]),
    };
    const redis: any = {
      client: {
        get: jest.fn().mockResolvedValue(redisHit ?? null),
        set: jest.fn().mockResolvedValue('OK'),
      },
    };
    return { prisma, redis, service: new BranchRollupService(prisma, redis) };
  }

  it('limits a branch manager to their branches and rejects others with 403', async () => {
    const { service, prisma } = build();
    const manager = {
      tenantId: 't1',
      role: 'MANAGER',
      allowedLocationIds: ['a', 'b'],
    };
    const res = await service.getRollup(manager, { timeframe: '7d' });
    expect(prisma.location.findMany.mock.calls[0][0].where).toEqual({
      tenantId: 't1',
      id: { in: ['a', 'b'] },
    });
    expect(res.branches.map((b) => b.locationId).sort()).toEqual(['a', 'b']);
    expect(res.branches.find((b) => b.locationId === 'a')).toMatchObject({
      visits: 4,
      noShowRate: 0.25,
      avgWaitMins: 5,
      avgServiceMins: 10,
      rating: 4,
    });
    await expect(
      service.getRollup(manager, { locationIds: ['c'] }),
    ).rejects.toThrow(ForbiddenException);
  });

  it('runs one grouped query and caches the result under the analytics: prefix', async () => {
    const { service, prisma, redis } = build();
    await service.getRollup({ tenantId: 't1', role: 'OWNER' }, {});
    expect(prisma.$queryRaw).toHaveBeenCalledTimes(1);
    const [key, , mode, ttl] = redis.client.set.mock.calls[0];
    expect(key).toMatch(/^analytics:rollup:t1:/);
    expect(mode).toBe('EX');
    expect(ttl).toBe(60);
  });

  it('serves a cache hit without touching the database', async () => {
    const cached = { timeframe: 'today', branches: [], total: {} };
    const { service, prisma } = build(JSON.stringify(cached));
    await expect(
      service.getRollup({ tenantId: 't1', role: 'OWNER' }, {}),
    ).resolves.toEqual(cached);
    expect(prisma.$queryRaw).not.toHaveBeenCalled();
  });

  it('keeps scoped and unscoped callers in separate cache entries', async () => {
    const a = build();
    await a.service.getRollup({ tenantId: 't1', role: 'OWNER' }, {});
    const b = build();
    await b.service.getRollup(
      { tenantId: 't1', role: 'MANAGER', allowedLocationIds: ['a'] },
      {},
    );
    expect(a.redis.client.set.mock.calls[0][0]).not.toBe(
      b.redis.client.set.mock.calls[0][0],
    );
  });
});
