import { OtpAttemptLimiter } from '../otp-attempt-limiter';

function fakeRedis() {
  const store = new Map<string, number>();
  return {
    get: (k: string) =>
      Promise.resolve(store.has(k) ? String(store.get(k)) : null),
    incr: (k: string) => {
      store.set(k, (store.get(k) ?? 0) + 1);
      return Promise.resolve(store.get(k)!);
    },
    expire: () => Promise.resolve(1),
    del: (...keys: string[]) => {
      keys.forEach((k) => store.delete(k));
      return Promise.resolve(keys.length);
    },
  };
}
const fail = async (l: OtpAttemptLimiter, n: number, email = 'a@b.co') => {
  for (let i = 0; i < n; i++) await l.recordFailure('login', email);
};

describe('OtpAttemptLimiter', () => {
  it('locks a code after five wrong guesses, whatever the letter case', async () => {
    const limiter = new OtpAttemptLimiter(fakeRedis());
    await fail(limiter, 4);
    await expect(
      limiter.assertAllowed('login', 'a@b.co'),
    ).resolves.toBeUndefined();
    await fail(limiter, 1, 'A@B.co');
    await expect(limiter.assertAllowed('login', 'a@b.co')).rejects.toThrow(
      /Request a new one/,
    );
  });

  it('gives a new code fresh guesses but keeps the hourly total', async () => {
    const limiter = new OtpAttemptLimiter(fakeRedis());
    for (let code = 0; code < 4; code++) {
      await limiter.codeIssued('login', 'a@b.co');
      await limiter.assertAllowed('login', 'a@b.co');
      await fail(limiter, 5);
    }
    await limiter.codeIssued('login', 'a@b.co');
    await expect(limiter.assertAllowed('login', 'a@b.co')).rejects.toThrow(
      /hour/,
    );
  });

  it('resets after a correct code', async () => {
    const limiter = new OtpAttemptLimiter(fakeRedis());
    await fail(limiter, 5);
    await limiter.clear('login', 'a@b.co');
    await expect(
      limiter.assertAllowed('login', 'a@b.co'),
    ).resolves.toBeUndefined();
  });
});
