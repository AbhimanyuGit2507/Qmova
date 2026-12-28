import { test, expect } from '@playwright/test';
import { isPublicCustomerPath } from '../../src/lib/public-paths';

test.describe('isPublicCustomerPath', () => {
  for (const p of ['/booking', '/booking/status', '/_tenant/[subdomain]/booking/[[...slug]]', '/t/acme/booking', '/customer/status/[id]', '/public/ticket/[id]', '/kiosk/[tenantId]', '/tv/[tenantId]', '/form/[token]/[stepId]', '/book/[tenantId]', '/news/[token]', '/alerts/[token]'])
    test(`public: ${p}`, () => expect(isPublicCustomerPath(p)).toBe(true));
  for (const p of ['/dashboard', '/dashboard/people', '/login', '/onboarding', '/super-admin', '/', '/bookings-report', '/customers', '/dashboard/settings/alerts'])
    test(`not public: ${p}`, () => expect(isPublicCustomerPath(p)).toBe(false));
  test('null', () => expect(isPublicCustomerPath(undefined)).toBe(false));
});
