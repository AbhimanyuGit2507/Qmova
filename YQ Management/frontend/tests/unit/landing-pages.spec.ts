import { test, expect } from '@playwright/test';
import { existsSync } from 'fs';
import { join } from 'path';
import { exampleAmount } from '../../src/components/landing/site/Estimator';
import { MOODS, moodLogo, type Mood } from '../../src/components/landing/site/moods';
import { INDUSTRY_PACKS } from '../../src/content/industries';
import { QMOVALANDING_INDUSTRY_ASSETS } from '../../src/config/qmova-landing-assets';
import { FALLBACK_PLANS, planAudience } from '../../src/config/qmova-pricing';

const luminance = (hex: string) => {
  const [r, g, b] = [1, 3, 5].map((i) => {
    const v = parseInt(hex.slice(i, i + 2), 16) / 255;
    return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
const contrast = (a: string, b: string) => {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
};

test.describe('industry pages', () => {
  for (const [name, mood] of Object.entries(MOODS) as [string, Mood][]) {
    test(`the logo can be read on the ${name} page`, () => {
      const { hero, scrolled } = moodLogo(mood);
      expect(contrast(hero.ink, mood.ground)).toBeGreaterThan(4.5);
      expect(contrast(hero.accent, mood.ground)).toBeGreaterThan(3);
      expect(contrast(scrolled.ink, '#F3F6F8')).toBeGreaterThan(4.5);
      expect(contrast(scrolled.accent, '#F3F6F8')).toBeGreaterThan(3);
    });
  }

  test('every photo exists', () => {
    const photos = [
      ...QMOVALANDING_INDUSTRY_ASSETS.map((a) => a.imageUrl),
      ...(JSON.stringify(INDUSTRY_PACKS).match(/\/media\/[\w./-]+\.webp/g) ?? []),
    ];
    expect(photos.length).toBeGreaterThan(20);
    for (const p of photos) expect(existsSync(join(__dirname, '../../public', p)), p).toBe(true);
  });
});

test('example amounts follow the currency', () => {
  expect(exampleAmount(450, 'ZAR')).toBe(450);
  expect(exampleAmount(450, 'USD')).toBe(45);
  expect(exampleAmount(450, 'INR')).toBe(900);
  expect(exampleAmount(3, 'USD')).toBe(1);
});

test('plans seeded with the first wording show the plain one, edited plans keep theirs', () => {
  const growth = FALLBACK_PLANS.find((p) => p.type === 'GROWTH')!;
  const old = 'High-throughput QSRs, large multi-doctor clinics, auto centers (100–500 tickets/day).';
  expect(planAudience({ ...growth, description: old })).toBe(growth.description);
  expect(planAudience({ ...growth, description: 'For my clients' })).toBe('For my clients');
});
