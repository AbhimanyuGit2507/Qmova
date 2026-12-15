import { test, expect } from '@playwright/test';
import { shouldAutoTriggerJoin } from '../../src/lib/booking-auto-trigger';

const base = { step: 5, armed: true, otpSent: false, loading: false };

test('fires once on entering step 5', () => {
  expect(shouldAutoTriggerJoin(base)).toBe(true);
});

test('does not fire again once disarmed (after an error or a loading flip)', () => {
  expect(shouldAutoTriggerJoin({ ...base, armed: false })).toBe(false);
});

test('does not fire while loading, after the OTP was sent, or on other steps', () => {
  expect(shouldAutoTriggerJoin({ ...base, loading: true })).toBe(false);
  expect(shouldAutoTriggerJoin({ ...base, otpSent: true })).toBe(false);
  expect(shouldAutoTriggerJoin({ ...base, step: 4 })).toBe(false);
});
