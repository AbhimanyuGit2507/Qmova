import { test, expect } from '@playwright/test';
import { monthCacheKey, providerQuery } from '../../src/hooks/useSlotAvailability';
import { maskContactForOtp } from '../../src/components/booking/types';

test.describe('booking availability helpers', () => {
  test('monthCacheKey matches the key SlotAndDetailsStep reads', () => {
    expect(monthCacheKey('svc-1', new Date(2027, 0, 15))).toBe('svc-1-1-2027');
    expect(monthCacheKey('svc-1', new Date(2027, 11, 1))).toBe('svc-1-12-2027');
  });

  test('providerQuery only adds an encoded providerId when one is chosen', () => {
    expect(providerQuery()).toBe('');
    expect(providerQuery('')).toBe('');
    expect(providerQuery('a b&c')).toBe('&providerId=a%20b%26c');
  });
});

test.describe('maskContactForOtp', () => {
  test('masks phones keeping the prefix and last four digits', () => {
    expect(maskContactForOtp('+27821234567', 'whatsapp')).toBe('+27*****4567');
  });

  test('masks the email local part and keeps the domain', () => {
    expect(maskContactForOtp('jane@example.com', 'email')).toBe('ja**@example.com');
    expect(maskContactForOtp('  ', 'email')).toBe('');
  });
});
