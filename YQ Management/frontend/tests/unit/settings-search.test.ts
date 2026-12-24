import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { canAccessPath } from '../../src/lib/navigation.ts';
import {
  SETTINGS_SEARCH_ITEMS,
  buildDynamicEntitySearchItems,
  damerauLevenshtein,
  getVisibleSettingsSearchItems,
  resolveSettingsNavigationTarget,
  searchSettings,
} from '../../src/lib/settings-search.ts';

test('damerauLevenshtein treats adjacent transpositions as edit distance 1', () => {
  assert.equal(damerauLevenshtein('workspace', 'wrokspace'), 1);
  assert.equal(damerauLevenshtein('payment', 'paymnt'), 1);
});

test('empty query returns curated popular items cleanly', () => {
  const res = searchSettings(SETTINGS_SEARCH_ITEMS, '   ');
  assert.ok(res.length > 0);
  assert.ok(res.every((r) => r.item.popular));
});

test('exact and prefix title matches rank higher than loose or typo matches', () => {
  const exact = searchSettings(SETTINGS_SEARCH_ITEMS, 'Customers check in by themselves');
  assert.equal(exact[0]?.item.id, 'workspace-self-serve');
  assert.equal(exact[0]?.matchedTypo, false);

  const prefix = searchSettings(SETTINGS_SEARCH_ITEMS, 'WhatsApp');
  assert.ok(prefix.length >= 3);
  assert.ok(prefix[0].score >= prefix[prefix.length - 1].score);
});

test('typo tolerance finds closest match dynamically ranked by edit distance', () => {
  const typo1 = searchSettings(SETTINGS_SEARCH_ITEMS, 'buisness name');
  assert.equal(typo1[0]?.item.id, 'workspace-name');

  const typo2 = searchSettings(SETTINGS_SEARCH_ITEMS, 'chatbott');
  assert.ok(typo2.some((r) => r.item.id === 'integrations-chatbot-enable'));

  const typo3 = searchSettings(SETTINGS_SEARCH_ITEMS, 'gogle review sheild');
  assert.equal(typo3[0]?.item.id, 'integrations-google');
});

test('exact match outscores a 1-typo query dynamically', () => {
  const exactRes = searchSettings(SETTINGS_SEARCH_ITEMS, 'Business name');
  const typoRes = searchSettings(SETTINGS_SEARCH_ITEMS, 'Buisness name');
  assert.ok(exactRes[0].score > typoRes[0].score);
});

test('every result provides a full Settings > ... breadcrumb chain and highlight href', () => {
  const res = searchSettings(SETTINGS_SEARCH_ITEMS, 'tax');
  assert.ok(res.length > 0);
  for (const r of res) {
    assert.equal(r.item.breadcrumb[0], 'Settings');
    assert.ok(r.item.breadcrumb.length >= 2);
    assert.ok(
      r.item.href.includes('highlight=') ||
        r.item.href.includes('edit=') ||
        r.item.href.includes('modal=') ||
        // branch page scrolls to its section from ?tab=
        (r.item.path === '/dashboard/settings/branch' && r.item.href.includes('tab=')),
    );
  }
});

test('RBAC filtering hides owner/admin settings from staff', () => {
  const user = { role: 'STAFF', allowedPages: [] };
  const staffItems = getVisibleSettingsSearchItems((path) => canAccessPath(user, path));
  assert.ok(staffItems.some((i) => i.path === '/dashboard/settings/personal'));
  assert.ok(!staffItems.some((i) => i.path === '/dashboard/settings/billing'));
  assert.ok(!staffItems.some((i) => i.path === '/dashboard/settings/developer'));
});

test('semantic matching resolves time/timing/holiday/cost intents to duration, hours, and payment settings', () => {
  const timeRes = searchSettings(SETTINGS_SEARCH_ITEMS, 'time');
  assert.ok(timeRes.some((r) => r.item.id === 'operations-services'));
  assert.ok(timeRes.some((r) => r.item.id === 'operations-locations'));

  const timingRes = searchSettings(SETTINGS_SEARCH_ITEMS, 'service timing');
  assert.equal(timingRes[0]?.item.id, 'operations-services');

  const costRes = searchSettings(SETTINGS_SEARCH_ITEMS, 'money');
  assert.ok(costRes.some((r) => r.item.path === '/dashboard/settings/payments' || r.item.path === '/dashboard/settings/billing'));
});

test('dynamic entity builder indexes services & locations with deep modal targets', () => {
  const dynamic = buildDynamicEntitySearchItems({
    locations: [{ id: 'loc-1', name: 'Theresa Park Campus', city: 'Pretoria', timezone: 'Africa/Johannesburg' }],
    services: [
      {
        id: 'svc-1',
        name: 'General Consultation',
        expectedDuration: 20,
        basePrice: 35000,
        priceCurrency: 'ZAR',
        locationId: 'loc-1',
      },
    ],
  });
  const combined = [...dynamic, ...SETTINGS_SEARCH_ITEMS];
  const svcMatches = searchSettings(combined, 'consultation time');
  assert.equal(svcMatches[0]?.item.id, 'entity-service-svc-1');
  assert.equal(svcMatches[0]?.item.kind, 'modal');

  const resolvedTiming = resolveSettingsNavigationTarget(svcMatches[0].item, 'consultation time');
  assert.equal(resolvedTiming.href, '/dashboard/services?edit=svc-1&section=availability');
  assert.equal(resolvedTiming.sectionHint, 'Timing & Availability');

  const resolvedPay = resolveSettingsNavigationTarget(svcMatches[0].item, 'consultation deposit');
  assert.equal(resolvedPay.href, '/dashboard/services?edit=svc-1&section=payments');

  const locMatches = searchSettings(combined, 'theresa park');
  assert.equal(locMatches[0]?.item.id, 'entity-location-loc-1');
  assert.equal(locMatches[0]?.item.href, '/dashboard/settings/branch?locationId=loc-1');
});

test('every result points at words that are on the settings pages', () => {
  const root = path.join(import.meta.dirname, '../../src');
  const pages = ['components', 'pages/dashboard'].flatMap((dir) =>
    fs
      .readdirSync(path.join(root, dir), { recursive: true, encoding: 'utf8' })
      .filter((file) => file.endsWith('.tsx'))
      .map((file) => fs.readFileSync(path.join(root, dir, file), 'utf8')),
  );
  const text = pages.join('\n');
  const lost = SETTINGS_SEARCH_ITEMS.filter((i) => i.targetLabel && !text.includes(i.targetLabel));
  assert.deepEqual(lost.map((i) => `${i.id}: ${i.targetLabel}`), []);
});
