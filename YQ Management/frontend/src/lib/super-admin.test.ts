// Run: node --test src/lib/super-admin.test.ts
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeExpiryPreview,
  formatMajorMoney,
  formatMinorMoney,
  formatUsdCost,
  getSubscriptionStatusMeta,
  STANDARD_GRANT_MONTHS,
} from './super-admin.ts';

test('STANDARD_GRANT_MONTHS restricts grants to 1, 3, 6, 12 months', () => {
  assert.deepEqual([...STANDARD_GRANT_MONTHS], [1, 3, 6, 12]);
});

test('formatMinorMoney and formatMajorMoney convert cents accurately', () => {
  assert.match(formatMinorMoney(79900, 'ZAR'), /799/);
  assert.match(formatMinorMoney(179950, 'ZAR'), /1,799\.5/);
  assert.match(formatMajorMoney(1250, 'USD'), /\$1,250/);
});

test('formatUsdCost preserves micro-cent precision under $0.01', () => {
  assert.equal(formatUsdCost(0.0095), '$0.0095');
  assert.equal(formatUsdCost(0.0001), '$0.0001');
  assert.equal(formatUsdCost(12.5), '$12.50');
});

test('getSubscriptionStatusMeta maps subscription states cleanly', () => {
  assert.deepEqual(getSubscriptionStatusMeta('ACTIVE'), { label: 'Active', tone: 'success' });
  assert.deepEqual(getSubscriptionStatusMeta('TRIAL'), { label: 'Trial', tone: 'info' });
  assert.deepEqual(getSubscriptionStatusMeta('CANCELLED'), { label: 'Cancelled', tone: 'danger' });
  assert.deepEqual(getSubscriptionStatusMeta(null), { label: 'No Plan', tone: 'neutral' });
});

test('computeExpiryPreview projects month terms forward accurately', () => {
  const oneMonth = computeExpiryPreview(1);
  const sixMonths = computeExpiryPreview(6);
  assert.ok(oneMonth.getTime() > Date.now());
  assert.ok(sixMonths.getTime() > oneMonth.getTime());
});

