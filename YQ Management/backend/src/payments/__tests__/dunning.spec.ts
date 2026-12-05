import { decideAfterFailure, dunningConfigFromEnv } from '../dunning';

describe('dunning', () => {
  const now = new Date('2026-01-10T00:00:00Z');
  const cfg = { maxAttempts: 4, retryDelaysDays: [1, 3, 5] };
  const at = (d: any) => d.nextAttemptAt.toISOString();

  it('schedules retries with the configured delays', () => {
    expect(at(decideAfterFailure(1, now, cfg))).toBe(
      '2026-01-11T00:00:00.000Z',
    );
    expect(at(decideAfterFailure(2, now, cfg))).toBe(
      '2026-01-13T00:00:00.000Z',
    );
    expect(at(decideAfterFailure(3, now, cfg))).toBe(
      '2026-01-15T00:00:00.000Z',
    );
  });

  it('suspends once max attempts have failed', () => {
    expect(decideAfterFailure(4, now, cfg).action).toBe('SUSPEND');
    expect(decideAfterFailure(9, now, cfg).action).toBe('SUSPEND');
  });

  it('reuses the last delay when the list is short', () => {
    const d = decideAfterFailure(3, now, {
      maxAttempts: 5,
      retryDelaysDays: [2],
    });
    expect(at(d)).toBe('2026-01-12T00:00:00.000Z');
  });

  it('rejects an invalid attempt number', () => {
    expect(() => decideAfterFailure(0, now, cfg)).toThrow(RangeError);
  });

  it('reads config from env with safe defaults', () => {
    expect(dunningConfigFromEnv({})).toEqual({
      maxAttempts: 4,
      retryDelaysDays: [1, 3, 5],
    });
    expect(
      dunningConfigFromEnv({
        ZA_BILLING_MAX_ATTEMPTS: '2',
        ZA_BILLING_RETRY_DAYS: '2, 4',
      } as any),
    ).toEqual({ maxAttempts: 2, retryDelaysDays: [2, 4] });
    expect(
      dunningConfigFromEnv({ ZA_BILLING_MAX_ATTEMPTS: 'x' } as any).maxAttempts,
    ).toBe(4);
  });
});
