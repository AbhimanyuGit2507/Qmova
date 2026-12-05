import { defineConfig } from '@playwright/test';

/** Pure-function tests: no browser, no servers. Run with `npm run test:unit`. */
export default defineConfig({
  testDir: './tests/unit',
  // *.test.ts files in this folder belong to the node:test suite.
  testMatch: '**/*.spec.ts',
  reporter: [['list']],
});
