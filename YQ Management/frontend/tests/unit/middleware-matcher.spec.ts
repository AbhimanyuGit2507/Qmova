import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { test, expect } from '@playwright/test';

const source = readFileSync(join(__dirname, '../../src/middleware.ts'), 'utf8');
const pattern = source.match(/'(\/\(\(\?!api.*)',/)![1].replace(/\\\\/g, '\\');
const runs = (path: string) => new RegExp(`^${pattern}$`).test(path);

test('service worker files are served as files on every business address', () => {
  for (const file of ['/sw.js', '/custom-sw.js', '/worker-e18496ea.js', '/swe-worker-5c72df51.js', '/workbox-abc.js']) {
    expect(runs(file), file).toBe(false);
  }
});

test('customer pages still go through the middleware', () => {
  for (const page of ['/booking', '/booking/status', '/checkin']) expect(runs(page), page).toBe(true);
});
