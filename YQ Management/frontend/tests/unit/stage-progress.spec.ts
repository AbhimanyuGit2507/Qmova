import { test, expect } from '@playwright/test';
import { isOrdering, stageProgress } from '../../src/lib/stage-progress';

const step = (status: string, type = 'SERVICE') => ({ status, type });

test.describe('stageProgress', () => {
  test('DONE and SKIPPED count, ORDER stages do not', () => {
    const p = stageProgress([step('DONE', 'ORDER'), step('DONE'), step('SKIPPED'), step('PENDING')]);
    expect([p.done, p.total, p.stages.length]).toEqual([2, 3, 3]);
  });
  test('a journey that is only an order still shows it', () => {
    expect(stageProgress([step('ACTIVE', 'ORDER')]).total).toBe(1);
  });
  test('ordering only while the order stage is active', () => {
    expect(isOrdering([step('ACTIVE', 'ORDER')])).toBe(true);
    expect(isOrdering([{ status: 'ACTIVE', templateStep: { type: 'ORDER' } }])).toBe(true);
    expect(isOrdering([step('DONE', 'ORDER'), step('ACTIVE')])).toBe(false);
  });
});
