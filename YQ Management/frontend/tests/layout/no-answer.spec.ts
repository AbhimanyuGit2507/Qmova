import { expect, test } from '@playwright/test';

const ID = '00000000-0000-4000-8000-000000000000';

for (const path of [`/customer/status/${ID}`, `/public/ticket/${ID}`]) {
  test(`${path}: a server that does not answer is not a missing ticket`, async ({ page }) => {
    await page.route(/\/public-visit\//, (route) => route.abort());
    await page.goto(path);
    await expect(page.getByText('We could not load this page')).toBeVisible({ timeout: 20_000 });
    await expect(page.getByText(/not found|couldn't find/i)).toHaveCount(0);

    await page.unroute(/\/public-visit\//);
    await page.route(/\/public-visit\//, (route) =>
      route.fulfill({ status: 404, contentType: 'application/json', body: '{"message":"Visit not found"}' }),
    );
    await page.getByRole('button', { name: 'Try again' }).click();
    await expect(page.getByText(/Visit Not Found|couldn't find this ticket/).first()).toBeVisible({ timeout: 20_000 });
  });
}
