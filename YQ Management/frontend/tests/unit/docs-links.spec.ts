import { execSync } from 'node:child_process';
import { test, expect } from '@playwright/test';
import { docPaths } from '../../src/lib/docs';

const paths = new Set(docPaths().map((p) => `/docs/${p.join('/')}`));

test('every /docs link written in the app has a page', () => {
  const found = execSync(`grep -rhoE "['\\"\\\`]/docs/[a-zA-Z0-9/_-]+" src content || true`, { encoding: 'utf8' });
  const links = [...new Set(found.split('\n').filter(Boolean).map((l) => l.slice(1).replace(/\/$/, '')))];
  expect(links.length).toBeGreaterThan(0);
  expect(links.filter((l) => !paths.has(l))).toEqual([]);
});

test('each section has a page and internal notes are not published', () => {
  for (const section of ['product', 'api', 'trust', 'legal', 'compliance', 'help', 'release-notes']) {
    expect(paths.has(`/docs/${section}`), section).toBe(true);
  }
  expect([...paths].filter((p) => p.startsWith('/docs/internal'))).toEqual([]);
});
