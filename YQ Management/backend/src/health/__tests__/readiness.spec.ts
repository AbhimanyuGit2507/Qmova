import { evaluateReadiness } from '../readiness';

const ok = async () => 1;
const fail = async () => Promise.reject(new Error('down'));

describe('evaluateReadiness', () => {
  it('is ready when db and redis respond and not draining', async () => {
    const r = await evaluateReadiness({
      db: ok,
      redis: ok,
      isDraining: () => false,
    });
    expect(r.ready).toBe(true);
    expect(r.checks).toEqual({ db: 'up', redis: 'up', draining: false });
  });

  it('is not ready when db fails', async () => {
    const r = await evaluateReadiness({
      db: fail,
      redis: ok,
      isDraining: () => false,
    });
    expect(r.ready).toBe(false);
    expect(r.checks.db).toBe('down');
  });

  it('is not ready when redis fails', async () => {
    const r = await evaluateReadiness({
      db: ok,
      redis: fail,
      isDraining: () => false,
    });
    expect(r.ready).toBe(false);
    expect(r.checks.redis).toBe('down');
  });

  it('is not ready while draining', async () => {
    const r = await evaluateReadiness({
      db: ok,
      redis: ok,
      isDraining: () => true,
    });
    expect(r.ready).toBe(false);
    expect(r.checks.draining).toBe(true);
  });

  it('treats a hung probe as down after the timeout', async () => {
    const r = await evaluateReadiness({
      db: () => new Promise(() => undefined),
      redis: ok,
      isDraining: () => false,
      timeoutMs: 20,
    });
    expect(r.checks.db).toBe('down');
    expect(r.ready).toBe(false);
  });
});
