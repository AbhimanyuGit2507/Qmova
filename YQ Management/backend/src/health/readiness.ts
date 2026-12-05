export interface ReadinessProbes {
  db: () => Promise<unknown>;
  redis: () => Promise<unknown>;
  isDraining: () => boolean;
  timeoutMs?: number;
}

export interface ReadinessResult {
  ready: boolean;
  status: 'ok' | 'unavailable';
  checks: { db: 'up' | 'down'; redis: 'up' | 'down'; draining: boolean };
}

async function probe(fn: () => Promise<unknown>, timeoutMs: number) {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    await Promise.race([
      fn(),
      new Promise((_, reject) => {
        timer = setTimeout(() => reject(new Error('timeout')), timeoutMs);
      }),
    ]);
    return 'up' as const;
  } catch {
    return 'down' as const;
  } finally {
    if (timer) clearTimeout(timer);
  }
}

/** Readiness = not draining AND database AND redis answer within the timeout. */
export async function evaluateReadiness(
  p: ReadinessProbes,
): Promise<ReadinessResult> {
  const timeoutMs = p.timeoutMs ?? 2000;
  const draining = p.isDraining();
  const [db, redis] = await Promise.all([
    probe(p.db, timeoutMs),
    probe(p.redis, timeoutMs),
  ]);
  const ready = !draining && db === 'up' && redis === 'up';
  return {
    ready,
    status: ready ? 'ok' : 'unavailable',
    checks: { db, redis, draining },
  };
}
