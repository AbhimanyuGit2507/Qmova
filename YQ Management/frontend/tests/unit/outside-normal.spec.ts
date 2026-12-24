import { test, expect } from '@playwright/test';
import { RECORD_TEMPLATES, outsideNormal } from '@yq/shared';

const field = (key: string) => RECORD_TEMPLATES.vitals.fields.find((f) => f.key === key)!;

test('a measurement outside the usual range is marked, a normal one is not', () => {
  const bp = { normalRange: '90–120 / 60–80' };
  expect(outsideNormal(bp, '148/95')).toBe(true);
  expect(outsideNormal(bp, '118/76')).toBe(false);
  expect(outsideNormal(bp, '118/95')).toBe(true);
  expect(outsideNormal({ normalRange: '36.1–37.2' }, '38,4')).toBe(true);
  expect(outsideNormal({ normalRange: '36.1–37.2' }, 36.8)).toBe(false);
});

test('words, blanks and boxes without a range are never marked', () => {
  expect(outsideNormal({ normalRange: '60–100' }, 'not taken')).toBe(false);
  expect(outsideNormal({ normalRange: '60–100' }, '')).toBe(false);
  expect(outsideNormal({}, '500')).toBe(false);
});

test('every range on the vital signs form can be read', () => {
  const ranged = RECORD_TEMPLATES.vitals.fields.filter((f) => f.normalRange);
  expect(ranged.length).toBeGreaterThan(3);
  for (const f of ranged) expect(outsideNormal(field(f.key), f.key.toLowerCase().includes('b') && f.normalRange!.includes('/') ? '999/999' : '9999'), f.key).toBe(true);
});
