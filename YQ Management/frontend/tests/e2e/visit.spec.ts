import { test, expect } from '@playwright/test';
import { loginAsAdmin } from './test-utils';

test.describe('Visit Management Flow', () => {
  const runId = Math.floor(Math.random() * 10000);
  const customerName = `E2E Customer ${runId}`;

  test.beforeEach(async ({ page }) => {
    await loginAsAdmin(page);
  });

  test('should add a walk-in from the desk', async ({ page }) => {
    await page.goto('/dashboard/service-desk');
    await page.getByRole('button', { name: 'Walk-In', exact: true }).click();

    const dialog = page.getByRole('dialog', { name: 'New walk-in' });
    await dialog.getByPlaceholder('e.g. John Doe').fill(customerName);
    await dialog.locator('select').first().selectOption({ label: 'Dental Check-up' });
    await dialog.getByRole('button', { name: 'Add to Waiting' }).click();

    await expect(dialog).toBeHidden();
    await expect(page.getByText(customerName).first()).toBeVisible();
  });

  test('should add a customer record', async ({ page }) => {
    await page.goto('/dashboard/customers');
    await expect(page.getByRole('heading', { level: 1, name: 'Customers' })).toBeVisible();
    await page.getByRole('button', { name: 'Add Customer', exact: true }).click();

    const dialog = page.getByRole('dialog', { name: 'Add customer' });
    await dialog.getByRole('textbox').first().fill(customerName);
    await dialog.getByRole('button', { name: 'Save customer' }).click();
    await expect(dialog).toBeHidden();
  });
});
