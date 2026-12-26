import type React from 'react';
import { DEFAULT_PRIMARY } from '@yq/shared';

export const DEFAULT_BRAND_COLOR = DEFAULT_PRIMARY;

interface Rgb {
  r: number;
  g: number;
  b: number;
}

const LIGHT_CARD_RGB: Rgb = { r: 255, g: 255, b: 255 };
const DARK_CARD_RGB: Rgb = { r: 18, g: 25, b: 51 }; // #121933
const SLATE_900_RGB: Rgb = { r: 15, g: 23, b: 42 }; // #0F172A

export function normalizeHexColor(input?: string | null, fallback = DEFAULT_BRAND_COLOR): string {
  const raw = String(input || '').trim().replace(/^#/, '');
  const expanded =
    raw.length === 3
      ? raw
          .split('')
          .map((c) => c + c)
          .join('')
      : raw;
  if (!/^[0-9a-fA-F]{6}$/.test(expanded)) return fallback;
  return `#${expanded.toUpperCase()}`;
}

export function hexToRgb(hex: string): Rgb {
  const norm = normalizeHexColor(hex);
  const clean = norm.slice(1);
  return {
    r: parseInt(clean.slice(0, 2), 16),
    g: parseInt(clean.slice(2, 4), 16),
    b: parseInt(clean.slice(4, 6), 16),
  };
}

function rgbToHex({ r, g, b }: Rgb): string {
  const clamp = (n: number) => Math.max(0, Math.min(255, Math.round(n)));
  return (
    '#' +
    [clamp(r), clamp(g), clamp(b)]
      .map((n) => n.toString(16).padStart(2, '0'))
      .join('')
      .toUpperCase()
  );
}

/** W3C WCAG 2.1 relative luminance (0..1). */
export function getRelativeLuminance(hex: string): number {
  const { r, g, b } = hexToRgb(hex);
  const lin = (channel: number) => {
    const s = channel / 255;
    return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
  };
  return 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
}

export function getContrastRatio(hexA: string, hexB: string): number {
  const lumA = getRelativeLuminance(hexA);
  const lumB = getRelativeLuminance(hexB);
  const lighter = Math.max(lumA, lumB);
  const darker = Math.min(lumA, lumB);
  return (lighter + 0.05) / (darker + 0.05);
}

/**
 * Mix two sRGB colors perceptually via OKLab (avoiding Chromium's low-chroma
 * powerless-hue bug in `oklch` neutral mixing).
 */
function srgbChannelToLinear(c: number): number {
  const s = c / 255;
  return s <= 0.04045 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
}

function linearToSrgbChannel(c: number): number {
  const clamped = Math.max(0, Math.min(1, c));
  const s = clamped <= 0.0031308 ? 12.92 * clamped : 1.055 * Math.pow(clamped, 1 / 2.4) - 0.055;
  return Math.round(s * 255);
}

function rgbToOklab(rgb: Rgb): [number, number, number] {
  const r = srgbChannelToLinear(rgb.r);
  const g = srgbChannelToLinear(rgb.g);
  const b = srgbChannelToLinear(rgb.b);
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  return [
    0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s,
    1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s,
    0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s,
  ];
}

function oklabToRgb([L, a, b]: [number, number, number]): Rgb {
  const l_ = L + 0.3963377774 * a + 0.2158037573 * b;
  const m_ = L - 0.1055613458 * a - 0.0638541728 * b;
  const s_ = L - 0.0894841775 * a - 1.291485548 * b;
  const l = l_ * l_ * l_;
  const m = m_ * m_ * m_;
  const s = s_ * s_ * s_;
  return {
    r: linearToSrgbChannel(+4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s),
    g: linearToSrgbChannel(-1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s),
    b: linearToSrgbChannel(-0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s),
  };
}

export function mixOklab(hexA: string, hexB: string, weightB: number): string {
  const t = Math.max(0, Math.min(1, weightB));
  const [L1, a1, b1] = rgbToOklab(hexToRgb(hexA));
  const [L2, a2, b2] = rgbToOklab(hexToRgb(hexB));
  return rgbToHex(
    oklabToRgb([L1 + (L2 - L1) * t, a1 + (a2 - a1) * t, b1 + (b2 - b1) * t]),
  );
}

/**
 * Adjusts a brand hex via OKLab mixing with dark/light anchor ONLY as much as
 * needed so solid button fills or surface text pass WCAG 2.1 AA (>= 4.5:1).
 */
export function ensureContrastAgainst(
  colorHex: string,
  backgroundHex: string,
  targetAnchorHex: string,
  minRatio = 4.5,
): string {
  const normalized = normalizeHexColor(colorHex);
  if (getContrastRatio(normalized, backgroundHex) >= minRatio) {
    return normalized;
  }

  let lo = 0;
  let hi = 1;
  let best = normalizeHexColor(targetAnchorHex);
  for (let i = 0; i < 16; i++) {
    const mid = (lo + hi) / 2;
    const candidate = mixOklab(normalized, targetAnchorHex, mid);
    if (getContrastRatio(candidate, backgroundHex) >= minRatio) {
      best = candidate;
      hi = mid;
    } else {
      lo = mid;
    }
  }
  return best;
}

export interface BrandThemeTokens {
  /** Original normalized brand color (or the default). */
  brand: string;
  /** Accessible foreground (#FFFFFF or #0F172A) guaranteed >= 4.5:1 on `brandSolid`. */
  brandFg: '#FFFFFF' | '#0F172A';
  /** Solid CTA fill guaranteed >= 4.5:1 against `brandFg` (preserves `brand` in nearly all cases). */
  brandSolid: string;
  /** Accessible brand-tinted text/icon color guaranteed >= 4.5:1 on the card and on `brandSoft`. */
  brandInk: string;
  /** Soft OKLab-derived background tint (CSS color-mix with static hex fallback). */
  brandSoft: string;
  /** Stronger OKLab-derived hover/active surface tint. */
  brandSoftStrong: string;
  /** Brand border accent blended with surface border. */
  brandBorder: string;
  /** Hover fill for solid brand buttons. */
  brandHover: string;
}

/** Qmova's navy in dark mode. The same as `--primary` in the dark block of globals.css. */
const DEFAULT_BRAND_DARK = '#B8C8FA';

function paleShade(brand: string): string {
  if (brand.toUpperCase() === DEFAULT_BRAND_COLOR) return DEFAULT_BRAND_DARK;
  return mixOklab('#FFFFFF', brand, 0.3);
}

/**
 * Generates a WCAG 2.1 AA-safe white-label palette from any tenant hex color.
 */
export function buildBrandTheme(
  rawColor?: string | null,
  isDark = false,
): BrandThemeTokens {
  const brand = normalizeHexColor(rawColor, DEFAULT_BRAND_COLOR);
  const cardHex = isDark ? rgbToHex(DARK_CARD_RGB) : rgbToHex(LIGHT_CARD_RGB);
  // A very dark brand would disappear into a dark page: use a pale shade of it.
  const shown = !isDark || getContrastRatio(brand, cardHex) >= 1.6 ? brand : paleShade(brand);
  const whiteContrast = getContrastRatio(shown, '#FFFFFF');
  const darkContrast = getContrastRatio(shown, '#0F172A');

  const brandFg: '#FFFFFF' | '#0F172A' =
    whiteContrast >= 4.5 || whiteContrast >= darkContrast ? '#FFFFFF' : '#0F172A';

  // Ensure solid fills always clear WCAG AA 4.5:1 against `brandFg`
  // (e.g. #1571FF ~4.38:1 vs white gently nudges to ~4.52:1 without altering hue).
  const brandSolid = ensureContrastAgainst(shown, brandFg, brandFg === '#FFFFFF' ? '#0F172A' : '#FFFFFF', 4.5);

  const inkAnchor = isDark ? '#FFFFFF' : rgbToHex(SLATE_900_RGB);
  const brandSoft = mixOklab(cardHex, brand, isDark ? 0.16 : 0.1);
  const brandInk = ensureContrastAgainst(
    ensureContrastAgainst(brand, cardHex, inkAnchor, 4.5),
    brandSoft,
    inkAnchor,
    4.55,
  );

  const borderAnchor = isDark ? '#27325A' : '#DDE3F0';
  const brandSoftStrong = mixOklab(cardHex, brand, isDark ? 0.24 : 0.18);
  const brandBorder = mixOklab(borderAnchor, brand, isDark ? 0.42 : 0.36);
  const brandHover = mixOklab(brandSolid, brandFg, 0.12);

  return {
    brand,
    brandFg,
    brandSolid,
    brandInk,
    brandSoft,
    brandSoftStrong,
    brandBorder,
    brandHover,
  };
}

/**
 * CSS custom property map applied to customer portal root containers so both
 * custom brand tokens and `@/components/ui` primitives (`bg-primary`, rings,
 * `ChoiceCard`) automatically inherit the tenant's WCAG-safe white-label palette.
 */
export function getBrandCssVars(
  rawColor?: string | null,
  isDark = false,
): React.CSSProperties {
  const t = buildBrandTheme(rawColor, isDark);
  return {
    '--brand': t.brandSolid,
    '--brand-raw': t.brand,
    '--brand-fg': t.brandFg,
    '--brand-ink': t.brandInk,
    '--brand-soft': `color-mix(in oklab, ${t.brandSolid} ${isDark ? '16%' : '10%'}, var(--card))`,
    '--brand-soft-strong': `color-mix(in oklab, ${t.brandSolid} ${isDark ? '24%' : '18%'}, var(--card))`,
    '--brand-border': `color-mix(in oklab, ${t.brandSolid} ${isDark ? '42%' : '36%'}, var(--border))`,
    '--brand-hover': t.brandHover,
    '--primary': t.brandSolid,
    '--primary-foreground': t.brandFg,
    '--ring': t.brandSolid,
  } as React.CSSProperties;
}

