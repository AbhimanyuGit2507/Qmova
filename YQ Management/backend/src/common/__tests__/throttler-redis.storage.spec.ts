import Redis from 'ioredis';
import { RedisThrottlerStorage } from '../throttler-redis.storage';

describe('RedisThrottlerStorage', () => {
  it('falls back to local counters when Redis errors', async () => {
    const s = new RedisThrottlerStorage({
      eval: jest.fn().mockRejectedValue(new Error('down')),
    });
    const a = await s.increment('k', 1000, 2, 0, 'default');
    const b = await s.increment('k', 1000, 2, 0, 'default');
    expect([a.totalHits, b.totalHits]).toEqual([1, 2]);
  });

  it('maps the script reply', async () => {
    const s = new RedisThrottlerStorage({
      eval: jest.fn().mockResolvedValue([5, 1500, 1, 3000]),
    });
    expect(await s.increment('k', 1000, 2, 3000, 'default')).toEqual({
      totalHits: 5,
      timeToExpire: 2,
      isBlocked: true,
      timeToBlockExpire: 3,
    });
  });

  // Real Redis: two storages stand in for two replicas.
  const live = process.env.THROTTLE_TEST_REDIS;
  (live ? it : it.skip)('shares one count across instances', async () => {
    const r1 = new Redis(live!);
    const r2 = new Redis(live!);
    const key = `t${Date.now()}`;
    const a = new RedisThrottlerStorage(r1);
    const b = new RedisThrottlerStorage(r2);
    expect((await a.increment(key, 5000, 2, 0, 'default')).totalHits).toBe(1);
    expect((await b.increment(key, 5000, 2, 0, 'default')).totalHits).toBe(2);
    expect((await a.increment(key, 5000, 2, 0, 'default')).totalHits).toBe(3);
    r1.disconnect();
    r2.disconnect();
  });
});
