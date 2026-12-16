import { test, expect } from '@playwright/test';
import { loginAsAdmin } from './test-utils';

test.describe('Board load', () => {
  test('Live Board renders a busy day of visits', async ({ page }) => {
    await loginAsAdmin(page);
    const visits = Array.from({ length: 80 }, (_, i) => ({
      id: `load-${i}`,
      displayId: `L${i}`,
      currentState: 'WAITING',
      source: 'WALK_IN',
      customer: { name: `Load Customer ${i}` },
      service: { name: 'Dental Check-up', expectedDuration: 30 },
      createdAt: new Date().toISOString(),
    }));
    await page.route(
      (url) => url.port === '3000' && url.pathname === '/visits',
      (route) => route.fulfill({ json: visits }),
    );

    await page.goto('/dashboard/service-desk');
    // A column draws 60 cards and hands the rest to the list view.
    const cards = page.locator('[data-testid^="visit-card-load-"]');
    await expect(cards).toHaveCount(60);
    await page.getByRole('button', { name: 'Show all 80 as a list' }).click();
    await expect(page.getByText('Load Customer 79', { exact: true })).toBeVisible();
  });
});
