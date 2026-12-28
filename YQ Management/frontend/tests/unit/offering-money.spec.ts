import { test, expect } from '@playwright/test';
import {
  emptyDraft,
  policyDraftFrom,
  policyOf,
  priceTyped,
  validatePolicy,
} from '../../src/components/offering/offering-model';

test('a business without a fee rule sees the switch off, as nothing is charged', () => {
  expect(policyDraftFrom({ default: null, overrides: [] }, 's1').isActive).toBe(false);
});

test('a fee rule that charges nothing is not saved as if it worked', () => {
  const rule = { ...policyDraftFrom(null), custom: true, isActive: true };
  expect(validatePolicy(rule).policyDeposit).toContain('Fill in a deposit or a fee');
  expect(validatePolicy({ ...rule, noShowFee: '50' })).toEqual({});
  expect(validatePolicy({ ...rule, isActive: false })).toEqual({});
});

test('typing the first price asks for payment at the counter; a later choice stays', () => {
  const draft = emptyDraft();
  const priced = { ...draft, ...priceTyped(draft, '250') };
  expect([policyOf(priced), priced.paymentTiming]).toEqual(['COUNTER', 'CHECKOUT']);
  const shownOnly = { ...priced, paymentTiming: 'NONE' as const };
  expect(priceTyped(shownOnly, '300')).toEqual({ price: '300' });
  expect(priceTyped(priced, '')).toEqual({ price: '' });
});
