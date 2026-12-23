import { Logger } from '@nestjs/common';
import { randomUUID } from 'crypto';

/**
 * Run a scheduled job on ONE server at a time.
 *
 * Every backend instance fires every @Cron. Without a lock, two instances
 * send every reminder and alert twice. This decorator takes a Redis lock
 * (SET NX PX) before running the job and releases it afterwards; the TTL
 * only matters if a process dies mid-run. A quick job keeps its lock for a
 * while, or a server whose clock is a second behind would run it again.
 *
 * Fail-closed: if Redis is unavailable the job is skipped on this tick
 * rather than run unlocked.
 *
 * Put it BELOW @Cron so @Cron decorates the wrapped method:
 *
 *   @Cron(CronExpression.EVERY_MINUTE)
 *   @SingleInstance('visit.slaMonitor', 55)
 *   async handleSlaMonitor() { ... }
 */

interface LockClient {
  set(...args: any[]): Promise<string | null>;
  eval(...args: any[]): Promise<unknown>;
}

const logger = new Logger('SingleInstance');
let lockClient: LockClient | null = null;
const instanceId = randomUUID();

/** Called once by RedisService when its client is created. */
export function registerCronLockClient(client: LockClient | null) {
  lockClient = client;
}

/** Below a minute, so a job that runs every minute never misses its turn. */
const MIN_HOLD_MS = 45_000;

// Let go of the key only if this instance still owns it.
const RELEASE_SCRIPT = `
if redis.call("get", KEYS[1]) == ARGV[1] then
  return redis.call("pexpire", KEYS[1], ARGV[2])
end
return 0`;

export function SingleInstance(name: string, ttlSeconds: number) {
  return function (
    _target: object,
    _key: string | symbol,
    descriptor: PropertyDescriptor,
  ) {
    const original = descriptor.value as (...args: any[]) => Promise<unknown>;

    descriptor.value = async function (this: unknown, ...args: any[]) {
      // Unit tests call jobs directly without Redis.
      if (process.env.NODE_ENV === 'test') return original.apply(this, args);

      if (!lockClient) {
        logger.warn(`Skipping ${name}: no Redis connection for the job lock.`);
        return;
      }
      const key = `lock:cron:v2:${name}`;
      const token = `${instanceId}:${randomUUID()}`;
      const startedAt = Date.now();
      let acquired = false;
      try {
        acquired =
          (await lockClient.set(key, token, 'PX', ttlSeconds * 1000, 'NX')) ===
          'OK';
      } catch (err: any) {
        logger.warn(
          `Skipping ${name}: job lock unavailable (${err?.message}).`,
        );
        return;
      }
      if (!acquired) return; // Another instance is running it.

      try {
        return await original.apply(this, args);
      } catch (err: any) {
        logger.error(`Job ${name} failed: ${err?.message}`, err?.stack);
      } finally {
        const hold =
          Math.min(MIN_HOLD_MS, ttlSeconds * 1000) - (Date.now() - startedAt);
        // 0 or less deletes the key at once.
        await lockClient
          .eval(RELEASE_SCRIPT, 1, key, token, Math.max(0, hold))
          .catch(() => undefined);
      }
    };
    // Keep the method name for logs and Nest's scheduler metadata.
    Object.defineProperty(descriptor.value, 'name', { value: original.name });
    return descriptor;
  };
}
