import { defineConfig } from '@playwright/test';

/**
 * Opens the built public pages in a browser at many widths. Needs no backend.
 * Run `npm run build`, then `npm run test:layout`.
 * CHROMIUM_PATH uses a browser that is already installed.
 */
const port = 3101;

export default defineConfig({
  testDir: './tests/layout',
  fullyParallel: true,
  workers: 3,
  forbidOnly: !!process.env.CI,
  reporter: [['list']],
  use: {
    baseURL: `http://localhost:${port}`,
    browserName: 'chromium',
    launchOptions: { executablePath: process.env.CHROMIUM_PATH || undefined },
  },
  webServer: {
    command: `npx next start -p ${port}`,
    url: `http://localhost:${port}/about`,
    reuseExistingServer: false,
    timeout: 60_000,
  },
});
