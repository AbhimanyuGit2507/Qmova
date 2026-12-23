import { test, expect } from '@playwright/test';
import { loginAsAdmin } from './test-utils';

test.describe('Billing & Plan Management', () => {
  test.beforeEach(async ({ page }) => {
    await loginAsAdmin(page);
  });

  test('opens the plan list, without the free trial', async ({ page }) => {
    await page.goto('/dashboard/settings/billing');

    await page.getByRole('button', { name: 'Renew or change' }).click();

    const modal = page.getByRole('dialog');
    await expect(modal.getByRole('heading', { name: 'Choose your plan' })).toBeVisible();
    await expect(modal.getByText('Trial', { exact: true })).toHaveCount(0);
  });
});
