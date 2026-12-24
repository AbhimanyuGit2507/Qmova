import { HttpException, HttpStatus } from '@nestjs/common';

type RedisLike = {
  get(key: string): Promise<string | null>;
  incr(key: string): Promise<number>;
  expire(key: string, seconds: number): Promise<unknown>;
  del(...keys: string[]): Promise<unknown>;
};

/** Wrong guesses allowed against one emailed code. */
export const MAX_ATTEMPTS_PER_CODE = 5;
/** Wrong guesses allowed for one address across all codes, per hour. */
export const MAX_ATTEMPTS_PER_HOUR = 20;

const CODE_TTL_SECONDS = 10 * 60;
const HOUR_SECONDS = 60 * 60;

/**
 * Counts wrong one-time codes per email address. The IP throttle alone is not
 * enough: a six-digit code can be guessed from many addresses at once.
 */
export class OtpAttemptLimiter {
  constructor(private readonly redis: RedisLike) {}

  private codeKey(intent: string, email: string) {
    return `otp_fail:${intent}:${email.toLowerCase()}`;
  }

  private hourKey(email: string) {
    return `otp_fail_hour:${email.toLowerCase()}`;
  }

  async assertAllowed(intent: string, email: string): Promise<void> {
    const [perCode, perHour] = await Promise.all([
      this.redis.get(this.codeKey(intent, email)),
      this.redis.get(this.hourKey(email)),
    ]);
    if (Number(perHour) >= MAX_ATTEMPTS_PER_HOUR) {
      throw new HttpException(
        'Too many wrong codes. Try again in an hour.',
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }
    if (Number(perCode) >= MAX_ATTEMPTS_PER_CODE) {
      throw new HttpException(
        'Too many wrong codes. Request a new one.',
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }
  }

  async recordFailure(intent: string, email: string): Promise<void> {
    await this.bump(this.codeKey(intent, email), CODE_TTL_SECONDS);
    await this.bump(this.hourKey(email), HOUR_SECONDS);
  }

  /** A new code gets its own five guesses; the hourly total carries on. */
  async codeIssued(intent: string, email: string): Promise<void> {
    await this.redis.del(this.codeKey(intent, email));
  }

  async clear(intent: string, email: string): Promise<void> {
    await this.redis.del(this.codeKey(intent, email), this.hourKey(email));
  }

  private async bump(key: string, ttl: number) {
    const count = await this.redis.incr(key);
    if (count === 1) await this.redis.expire(key, ttl);
  }
}
