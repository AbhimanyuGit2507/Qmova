import { test, expect } from '@playwright/test';
import {
  formatMinorCurrency,
  getCurrencySymbol,
  getMinOnlineThreshold,
  getMinStripeCents,
  isZeroDecimalCurrency,
} from '../../src/lib/currency';
import { buildTenantPortalPath, extractSubdomainFromPath } from '../../src/lib/portal-routes';

test.describe('currency & portal-routes helpers', () => {
  test('formats decimal currencies and zero-decimal currencies accurately', () => {
    expect(isZeroDecimalCurrency('JPY')).toBe(true);
    expect(isZeroDecimalCurrency('ZAR')).toBe(false);
    expect(getCurrencySymbol('ZAR')).toBe('R');
    expect(formatMinorCurrency(15000, 'ZAR')).toBe('R150.00');
    expect(formatMinorCurrency(2500, 'USD')).toBe('$25.00');
    expect(formatMinorCurrency(1500, 'JPY')).toBe('¥1,500');
    expect(formatMinorCurrency(5000, 'KRW')).toBe('KRW 5,000');
  });

  test('computes gateway minimum thresholds properly', () => {
    expect(getMinStripeCents('ZAR')).toBe(800);
    expect(getMinStripeCents('USD')).toBe(50);
    expect(getMinOnlineThreshold('ZAR', 'paystack')).toBe(100);
    expect(getMinOnlineThreshold('ZAR', 'stripe')).toBe(800);
  });

  test('preserves /t/[subdomain] prefix only when currently inside path-scoped tenant portal', () => {
    expect(extractSubdomainFromPath('/t/acme/booking/haircut')).toBe('acme');
    expect(extractSubdomainFromPath('/booking/haircut')).toBeNull();

    expect(buildTenantPortalPath('/booking/status', '/t/acme/booking', 'acme')).toBe(
      '/t/acme/booking/status',
    );
    expect(buildTenantPortalPath('checkin', '/booking', 'acme')).toBe('/checkin');
    expect(buildTenantPortalPath('/booking', '/customer/lookup', 'acme')).toBe('/booking');
  });
});

