import { test, expect, type Page } from '@playwright/test';
import { loginAsAdmin } from './test-utils';

const minutesAgo = (m: number) => new Date(Date.now() - m * 60_000).toISOString();

const visit = (over: Record<string, unknown>) => ({
  currentState: 'WAITING',
  source: 'WALK_IN',
  service: { name: 'Dental Check-up', expectedDuration: 30 },
  createdAt: new Date().toISOString(),
  ...over,
});

/** Today's board and the drawer read the same mocked visits; writes are recorded. */
async function mockVisits(page: Page, visits: ReturnType<typeof visit>[]) {
  const posted: string[] = [];
  await page.route(
    (url) => url.port === '3000' && /^\/(visits|visit-steps)(\/|$)/.test(url.pathname),
    async (route) => {
      const { pathname } = new URL(route.request().url());
      if (route.request().method() !== 'GET') {
        posted.push(pathname);
        return route.fulfill({ json: { announced: true, displayId: 'Q007', customerName: 'Sam Carter', whatsappConnected: false } });
      }
      const one = visits.find((v) => pathname === `/visits/${(v as { id?: string }).id}`);
      return route.fulfill({ json: one ?? visits });
    },
  );
  return posted;
}

test.describe('Service Desk (Live Board)', () => {
  test.beforeEach(async ({ page }) => {
    await loginAsAdmin(page);
  });

  test('main sidebar folds while the details panel is open and returns after', async ({ page }) => {
    await mockVisits(page, [visit({ id: 'v-side', displayId: 'Q001', customer: { name: 'Jane Doe' } })]);
    await page.goto('/dashboard/service-desk');

    const sidebar = page.getByRole('complementary', { name: 'Primary Sidebar' });
    await expect(sidebar).toHaveClass(/w-sidebar-w/);
    await page.getByTestId('visit-card-v-side').getByText('Jane Doe').click();
    await expect(page.getByRole('complementary', { name: 'Visit details' })).toBeVisible();
    await expect(sidebar).toHaveClass(/w-\[64px\]/);

    await page.getByRole('button', { name: 'Close details' }).click();
    await expect(sidebar).toHaveClass(/w-sidebar-w/);
  });

  test('shows wait times and warns when Announce cannot reach WhatsApp', async ({ page }) => {
    const posted = await mockVisits(page, [
      visit({ id: 'v-wait', displayId: 'Q007', customer: { name: 'Sam Carter' }, waitingStart: minutesAgo(6), createdAt: minutesAgo(6) }),
    ]);
    await page.goto('/dashboard/service-desk');

    const card = page.getByTestId('visit-card-v-wait');
    await expect(card).toContainText('6m waiting');
    await card.getByText('Sam Carter').click();

    const details = page.getByRole('complementary', { name: 'Visit details' });
    await expect(details.getByText('Waiting time')).toBeVisible();
    await expect(details.getByText('Est. wait')).toBeVisible();
    await expect(details.getByText('Est. finish time')).toBeVisible();

    await details.getByRole('button', { name: 'Announce', exact: true }).click();
    await expect(page.getByText(/WhatsApp message not sent, WhatsApp is not connected/)).toBeVisible();
    expect(posted).toContain('/visits/v-wait/announce');
  });

  test('Start begins service in one click when the stage needs no scan', async ({ page }) => {
    const posted = await mockVisits(page, [visit({ id: 'v-start', displayId: 'Q005', customer: { name: 'Sam Carter' } })]);
    await page.goto('/dashboard/service-desk');

    await page.getByTestId('visit-card-v-start').getByRole('button', { name: 'Start', exact: true }).click();
    await expect.poll(() => posted).toContain('/visits/v-start/start');
    await expect(page.getByRole('dialog')).toHaveCount(0);
  });

  test('Start asks for a QR scan when the stage requires one, with a manual override', async ({ page }) => {
    const posted = await mockVisits(page, [
      visit({
        id: 'v-scan',
        displayId: 'Q006',
        customer: { name: 'Sam Carter' },
        visitSteps: [{ id: 'step-1', stepOrder: 0, status: 'PENDING', name: 'Triage', templateStep: { requiresQrScan: true } }],
      }),
    ]);
    await page.goto('/dashboard/service-desk');

    await page.getByTestId('visit-card-v-scan').getByRole('button', { name: 'Start', exact: true }).click();
    const dialog = page.getByRole('dialog', { name: 'Start Service' });
    await dialog.getByRole('button', { name: /Start Without Scan/ }).click();

    await expect(dialog).toBeHidden();
    expect(posted).toContain('/visits/v-scan/start');
  });

  test('search narrows the board in both Kanban and List views', async ({ page }) => {
    await mockVisits(page, [
      visit({ id: 'v-a', displayId: 'W001', customer: { name: 'Walkin Customer' } }),
      visit({ id: 'v-b', displayId: 'W002', customer: { name: 'Other Person' } }),
    ]);
    await page.goto('/dashboard/service-desk');
    await expect(page.getByText('Walkin Customer')).toBeVisible();

    await page.getByRole('textbox', { name: 'Search' }).fill('walkin');
    await expect(page.getByText('Other Person')).toBeHidden();
    await page.getByRole('group', { name: 'View' }).getByRole('button', { name: 'List' }).click();
    await expect(page.getByText('Walkin Customer')).toBeVisible();
    await expect(page.getByText('Other Person')).toBeHidden();
  });

  test('a visit with stages left offers the next stage, not completion', async ({ page }) => {
    const posted = await mockVisits(page, [
      visit({
        id: 'v-multi',
        displayId: 'MED-101',
        currentState: 'IN_SERVICE',
        serviceStart: minutesAgo(5),
        customer: { name: 'Sarah Connor' },
        visitSteps: [
          { id: 'step-1', stepOrder: 0, status: 'DONE', name: 'Triage' },
          { id: 'step-2', stepOrder: 1, status: 'ACTIVE', name: 'Consultation' },
          { id: 'step-3', stepOrder: 2, status: 'PENDING', name: 'Pharmacy' },
        ],
      }),
    ]);
    await page.goto('/dashboard/service-desk');

    const card = page.getByTestId('visit-card-v-multi');
    await expect(card.getByRole('button', { name: 'Complete' })).toHaveCount(0);
    await card.getByRole('button', { name: 'Next: Pharmacy' }).click();
    await expect.poll(() => posted.join()).toContain('/visit-steps/step-2/advance');
  });
});
