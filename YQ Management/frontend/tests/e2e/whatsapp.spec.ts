import { test, expect } from '@playwright/test';
import { loginAsRole } from './test-utils';

test.describe('WhatsApp Settings E2E Flow', () => {
  test.beforeEach(async ({ page }) => {
    // Login as SUPER_ADMIN to ensure FeatureGuard does not lock WhatsApp integrations
    await loginAsRole(page, 'SUPER_ADMIN');
  });

  test('Should link WhatsApp by QR and show it as connected', async ({ page }) => {
    // 1. Intercept Status endpoint
    let state = 'close';
    let qr: string | undefined;
    await page.route('**/whatsapp/status', async route => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ state, qr: state === 'open' ? undefined : qr })
      });
    });

    // 2. Intercept Connect (QR) endpoint
    await page.route('**/whatsapp/connect', async route => {
      qr = 'data:image/png;base64,iVBORw0KGgo=';
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ qr, state: 'connecting' })
      });
    });

    // 3. Ensure tenant uses the QR connection
    await page.route('**/tenant/me', async route => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ id: 'tenant-123', whatsappProvider: 'EVOLUTION' })
      });
    });

    // 4. Open the WhatsApp settings tab and link by QR
    await page.goto('/dashboard/settings/integrations');
    await expect(page.getByText('Your number could be banned')).toBeVisible();
    await page.getByRole('button', { name: 'Show QR code' }).click();
    // Nothing is linked until the ban risk is accepted.
    await expect(page.getByAltText('WhatsApp QR code')).toBeHidden();
    await page.getByRole('button', { name: 'I accept the risk, show the code' }).click();
    await expect(page.getByAltText('WhatsApp QR code')).toBeVisible();

    // 5. Simulate the phone scanning the code
    state = 'open';
    await page.reload();
    await expect(page.getByText('Connected', { exact: true })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Disconnect WhatsApp' })).toBeVisible();
  });
});
