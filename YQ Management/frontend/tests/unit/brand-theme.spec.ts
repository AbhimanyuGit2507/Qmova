import { test, expect } from '@playwright/test';
import { readFileSync } from 'node:fs';
import {
  buildBrandTheme,
  getBrandCssVars,
  getContrastRatio,
  normalizeHexColor,
} from '../../src/lib/brand-theme';
import { callColours } from '../../src/components/tv/tv-colours';

test.describe('brand-theme WCAG AA OKLab engine', () => {
  const EXTREME_COLORS = ['#FACC15', '#14B8A6', '#0F172A', '#1571FF', '#FFFFFF', '#000000', '#06B6D4', '#F59E0B'];

  for (const hex of EXTREME_COLORS) {
    for (const isDark of [false, true]) {
      test(`${hex} (${isDark ? 'dark' : 'light'}) guarantees >= 4.5:1 button and ink contrast`, () => {
        const theme = buildBrandTheme(hex, isDark);
        const buttonContrast = getContrastRatio(theme.brandSolid, theme.brandFg);
        const cardBg = isDark ? '#121933' : '#FFFFFF';
        const inkContrast = getContrastRatio(theme.brandInk, cardBg);

        expect(buttonContrast).toBeGreaterThanOrEqual(4.5);
        expect(inkContrast).toBeGreaterThanOrEqual(4.5);
      });
    }
  }

  test('bright yellow #FACC15 chooses dark #0F172A foreground and darkens ink for white card', () => {
    const t = buildBrandTheme('#FACC15', false);
    expect(t.brandFg).toBe('#0F172A');
    expect(getContrastRatio(t.brandInk, '#FFFFFF')).toBeGreaterThanOrEqual(4.5);
  });

  test('mid-luminance teal #14B8A6 chooses dark #0F172A foreground (>= 7:1)', () => {
    const t = buildBrandTheme('#14B8A6', false);
    expect(t.brandFg).toBe('#0F172A');
    expect(getContrastRatio('#14B8A6', t.brandFg)).toBeGreaterThanOrEqual(7);
  });

  test('deep navy #0F172A chooses #FFFFFF foreground and turns pale in dark mode, so buttons still show', () => {
    const light = buildBrandTheme('#0F172A', false);
    expect(light.brandFg).toBe('#FFFFFF');

    const dark = buildBrandTheme('#0F172A', true);
    expect(dark.brandFg).toBe('#0F172A');
    expect(getContrastRatio(dark.brandSolid, '#121933')).toBeGreaterThanOrEqual(3);
    expect(getContrastRatio(dark.brandInk, '#121933')).toBeGreaterThanOrEqual(4.5);
  });

  test('CSS vars use color-mix(in oklab, ...) and never oklch', () => {
    const vars = getBrandCssVars('#14B8A6', false) as Record<string, string>;
    expect(vars['--brand-soft']).toContain('color-mix(in oklab');
    expect(vars['--brand-soft']).not.toContain('oklch');
    expect(vars['--primary-foreground']).toBe('#0F172A');
  });

  test('normalizeHexColor expands 3-char hex and falls back to Qmova navy', () => {
    expect(normalizeHexColor('#abc')).toBe('#AABBCC');
    expect(normalizeHexColor('invalid')).toBe('#14245C');
    expect(normalizeHexColor(null)).toBe('#14245C');
  });
});

test('portal text uses the readable brand ink, not the raw fill', () => {
  const vars = getBrandCssVars('#FDE047') as Record<string, string>;
  expect(getContrastRatio(vars['--brand-ink'], '#FFFFFF')).toBeGreaterThanOrEqual(4.5);
  const css = readFileSync('src/styles/globals.css', 'utf8');
  expect(css).toMatch(/\[data-brand-scope\] \.text-primary[\s\S]{0,80}color: var\(--brand-ink\)/);
});

test('brand ink stays readable on the soft brand tint used for chips', () => {
  for (const color of ['#1571FF', '#0F766E', '#FDE047', '#DC2626']) {
    for (const dark of [false, true]) {
      const theme = buildBrandTheme(color, dark);
      expect(getContrastRatio(theme.brandInk, theme.brandSoft)).toBeGreaterThanOrEqual(4.5);
    }
  }
});

test('the TV shows a call in signal yellow until the business picks its own colour', () => {
  const yellow = { fill: '#FFC629', text: '#0E1733' };
  expect(callColours(null, '#000000')).toEqual(yellow);
  expect(callColours('#14245C', '#FFFFFF')).toEqual(yellow);
  expect(callColours('#0F766E', '#FFFFFF').fill).toBe('#0F766E');
});
