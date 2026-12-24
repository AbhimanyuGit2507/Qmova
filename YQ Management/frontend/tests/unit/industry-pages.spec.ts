import { existsSync, readFileSync } from 'node:fs';
import { test, expect } from '@playwright/test';
import { INDUSTRY_PACKS } from '../../src/content/industries';
import { MOODS, type Mood } from '../../src/components/landing/site/moods';
import { SITE_ROUTES } from '../../src/config/site-routes';

const unique = (list: string[]) => expect(new Set(list).size).toBe(list.length);

/** Width and height from a JPEG's frame header. */
function jpegSize(path: string): [number, number] {
  const b = readFileSync(path);
  for (let i = 2; i < b.length; i += 2 + b.readUInt16BE(i + 2)) {
    if (b[i + 1] >= 0xc0 && b[i + 1] <= 0xc3) return [b.readUInt16BE(i + 7), b.readUInt16BE(i + 5)];
  }
  throw new Error(`${path} is not a JPEG`);
}

const luminance = (hex: string) =>
  [1, 3, 5]
    .map((i) => parseInt(hex.slice(i, i + 2), 16) / 255)
    .map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4))
    .reduce((sum, c, i) => sum + c * [0.2126, 0.7152, 0.0722][i], 0);
const contrast = (a: string, b: string) => {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
};

test.describe('industry pages', () => {
  test('titles and descriptions fit a search result and are not repeated', () => {
    for (const p of INDUSTRY_PACKS) {
      expect(p.seo.title.length, `${p.slug} title`).toBeLessThanOrEqual(62);
      expect(p.seo.description.length, `${p.slug} description`).toBeGreaterThanOrEqual(110);
      expect(p.seo.description.length, `${p.slug} description`).toBeLessThanOrEqual(160);
    }
    unique(INDUSTRY_PACKS.map((p) => p.seo.title));
    unique(INDUSTRY_PACKS.map((p) => p.seo.description));
    unique(INDUSTRY_PACKS.map((p) => p.hero.title));
  });

  test('every picture a page uses exists, with a share image of 1200 by 630', () => {
    for (const p of INDUSTRY_PACKS) {
      for (const src of [p.card, p.day.photo, p.kinds.photo, p.finalCta.still]) {
        expect(existsSync(`public${src}`), `${p.slug} ${src}`).toBe(true);
      }
      unique([p.day.photo, p.kinds.photo, p.finalCta.still]);
      expect(jpegSize(`public/media/og/${p.slug}.jpg`), p.slug).toEqual([1200, 630]);
    }
    expect(jpegSize('public/media/og/qmova.jpg')).toEqual([1200, 630]);
  });

  test('every page says what it does not do, names the plan for paid extras and is in the sitemap', () => {
    for (const p of INDUSTRY_PACKS) {
      expect(p.limits.length, p.slug).toBeGreaterThanOrEqual(3);
      expect(p.questions.length, p.slug).toBeGreaterThanOrEqual(5);
      // These start on the Growth plan (shared/plans.ts), so an extra about them must say so.
      for (const e of p.extras.filter((x) => /whatsapp|review requests|logo|spoken/i.test(x.title))) {
        expect(e.plan, `${p.slug}: ${e.title}`).toBe('Growth');
      }
      expect(SITE_ROUTES.find((r) => r.path === `/for/${p.slug}`)?.lastmod, p.slug).toBeTruthy();
    }
  });

  test('text keeps a contrast of 4.5 to 1 on every ground', () => {
    for (const [name, m] of Object.entries(MOODS) as [string, Mood][]) {
      expect(contrast(m.heroInk ?? m.ink, m.ground), `${name} hero`).toBeGreaterThanOrEqual(4.5);
      expect(contrast(m.accentInk, m.tint), `${name} accent`).toBeGreaterThanOrEqual(4.5);
      expect(contrast(m.ink, m.tint), `${name} body`).toBeGreaterThanOrEqual(7);
    }
  });
});
