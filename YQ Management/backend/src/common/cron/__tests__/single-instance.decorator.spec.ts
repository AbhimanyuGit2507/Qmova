import {
  SingleInstance,
  registerCronLockClient,
} from '../single-instance.decorator';

function fakeRedis() {
  const store = new Map<string, string>();
  return {
    store,
    set: jest.fn(async (key: string, value: string, ..._rest: any[]) => {
      if (store.has(key)) return null;
      store.set(key, value);
      return 'OK';
    }),
    eval: jest.fn(
      async (
        _s: string,
        _n: number,
        key: string,
        token: string,
        hold: number,
      ) => {
        expect(hold).toBeGreaterThan(9_000);
        if (store.get(key) === token) store.delete(key);
        return 1;
      },
    ),
  };
}

class Jobs {
  runs = 0;
  @SingleInstance('test.job', 10)
  async job(release?: Promise<void>) {
    this.runs++;
    if (release) await release;
  }
}

describe('SingleInstance', () => {
  const env = process.env.NODE_ENV;
  beforeEach(() => (process.env.NODE_ENV = 'production'));
  afterEach(() => {
    process.env.NODE_ENV = env;
    registerCronLockClient(null);
  });

  it('runs a job on only one instance at a time, then lets go of it after a while', async () => {
    const redis = fakeRedis();
    registerCronLockClient(redis);
    const a = new Jobs();
    const b = new Jobs();
    let release!: () => void;
    const gate = new Promise<void>((r) => (release = r));

    const first = a.job(gate);
    await b.job(); // lock held by `a`
    expect(b.runs).toBe(0);
    release();
    await first;
    expect(a.runs).toBe(1);
    expect(redis.store.size).toBe(0);

    await b.job(); // lock free again
    expect(b.runs).toBe(1);
  });

  it('skips the job when Redis is unavailable (fail-closed)', async () => {
    const jobs = new Jobs();
    await jobs.job();
    expect(jobs.runs).toBe(0);

    registerCronLockClient({
      set: jest.fn().mockRejectedValue(new Error('down')),
      eval: jest.fn(),
    });
    await jobs.job();
    expect(jobs.runs).toBe(0);
  });
});
