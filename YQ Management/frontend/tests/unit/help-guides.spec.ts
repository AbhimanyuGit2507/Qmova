import fs from 'node:fs';
import path from 'node:path';
import { test, expect } from '@playwright/test';
import { PLAN_FEATURE_CATALOG } from '@yq/shared';
import { guideParts, HELP_GROUPS, HELP_GUIDES, helpGuide, searchGuides } from '../../src/content/help/guides';

const root = path.join(__dirname, '../..');
const read = (dir: string): string =>
  fs
    .readdirSync(dir, { withFileTypes: true })
    .map((f) => {
      const full = path.join(dir, f.name);
      if (f.isDirectory()) return /landing|super-admin/.test(f.name) ? '' : read(full);
      return /\.tsx?$/.test(f.name) ? fs.readFileSync(full, 'utf8') : '';
    })
    .join('\n');
const tidy = (s: string) =>
  s
    .replace(/&apos;|&rsquo;|’/g, "'")
    .replace(/&ldquo;|&rdquo;|[“”]/g, '"')
    .replace(/&amp;/g, '&')
    .replace(/\s+/g, ' ');
// The names of the alerts are shared with the server that sends them.
const alerts = fs.readFileSync(path.join(root, '../shared/alerts.ts'), 'utf8');
const screens = tidy([...['components', 'pages', 'lib'].map((d) => read(path.join(root, 'src', d))), alerts].join('\n'));

const texts = (g: (typeof HELP_GUIDES)[number]) => [
  g.summary,
  ...(g.before ?? []),
  ...g.steps,
  ...g.test,
  ...(g.problems ?? []).flatMap((p) => [p.q, p.a]),
];

for (const g of HELP_GUIDES) {
  test(`${g.id}: every word a guide points at is on a screen`, () => {
    const labels = texts(g).flatMap((t) => guideParts(t).filter((p) => p.label).map((p) => tidy(p.text)));
    // As a whole label: between tags, quotes or backticks, with an optional star, icon or space.
    const shown = (l: string) =>
      new RegExp(`[>"'\`}] ?${l.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')} ?[<"'\`{,\\\\]`).test(screens);
    expect(labels.filter((l) => !shown(l))).toEqual([]);
  });

  test(`${g.id}: the button leads to a page that exists`, () => {
    const file = path.join(root, 'src/pages', g.href.split('?')[0]);
    expect([`${file}.tsx`, `${file}/index.tsx`].some((f) => fs.existsSync(f)), g.href).toBe(true);
  });
}

test('guides are complete and point at each other', () => {
  const ids = HELP_GUIDES.map((g) => g.id);
  expect(new Set(ids).size).toBe(ids.length);
  for (const g of HELP_GUIDES) {
    expect(HELP_GROUPS.map((x) => x.id)).toContain(g.group);
    expect(g.steps.length, g.id).toBeGreaterThan(1);
    expect(g.test.length, g.id).toBeGreaterThan(0);
    expect((g.related ?? []).filter((r) => !helpGuide(r) || r === g.id), g.id).toEqual([]);
    for (const t of texts(g)) expect((t.match(/\*\*/g) ?? []).length % 2, t).toBe(0);
  }
  for (const { id } of HELP_GROUPS) expect(HELP_GUIDES.some((g) => g.group === id), id).toBe(true);
});

test('every feature on the plans has a guide', () => {
  const covered: Record<string, string> = {
    walkInQr: 'qr-poster',
    onlinePortal: 'booking-page',
    checkout: 'online-payments',
    tvDisplay: 'lobby-screen',
    emailTracking: 'messages',
    whatsappChat: 'whatsapp',
    whatsappChatbot: 'whatsapp-assistant',
    textToSpeech: 'lobby-screen',
    customBranding: 'branding',
    whiteLabeling: 'branding',
    customDomain: 'own-address',
    poweredByBadge: 'branding',
    emailMarketing: 'email-news',
    reviewAuditing: 'ratings',
    crossBranchAnalytics: 'analytics',
    crmWebhooks: 'webhooks',
    apiAccess: 'api',
  };
  for (const { id } of PLAN_FEATURE_CATALOG) expect(helpGuide(covered[id]), id).toBeTruthy();
});

test('search finds a guide by what people type', () => {
  const first = (q: string) => searchGuides(q)[0]?.id;
  expect(first('whatsapp')).toMatch(/^whatsapp/);
  expect(first('tv')).toBe('lobby-screen');
  expect(first('refund')).toBeTruthy();
  expect(first('google review')).toBe('ratings');
  expect(searchGuides('no names on the wall')[0]?.id).toBe('lobby-screen');
  expect(searchGuides('xyzzy')).toEqual([]);
});
