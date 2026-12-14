import { test, expect } from '@playwright/test';
import { computeFullJitterDelayMs } from '../../src/hooks/useResilientVisitSync';

test.describe('useResilientVisitSync full-jitter backoff', () => {
  test('bounds exponential full jitter between 250ms and 30000ms', () => {
    // At rand=0.999 attempt 0 -> <= 1000ms
    expect(computeFullJitterDelayMs(0, 1000, 30000, () => 0.999)).toBeLessThanOrEqual(1000);
    // At rand=0 -> minimum 250ms floor
    expect(computeFullJitterDelayMs(5, 1000, 30000, () => 0)).toBe(250);
    // At attempt 8 -> capped at 30000ms
    expect(computeFullJitterDelayMs(8, 1000, 30000, () => 1)).toBe(30000);
    // At attempt 2 -> ceiling 4000ms -> rand=0.5 -> 2000ms
    expect(computeFullJitterDelayMs(2, 1000, 30000, () => 0.5)).toBe(2000);
  });
});

