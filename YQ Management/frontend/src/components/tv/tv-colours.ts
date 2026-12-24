import { buildBrandTheme, ensureContrastAgainst, getContrastRatio } from '@/lib/brand-theme';

/** The three backgrounds under Settings, Lobby screen and voice. */
export const TV_THEMES: Record<string, { bg: string; panel: string; line: string; text: string; muted: string }> = {
  obsidian: { bg: '#000000', panel: '#17171B', line: '#33333B', text: '#FFFFFF', muted: '#B6B6C2' },
  midnight: { bg: '#0B1533', panel: '#152249', line: '#2C3D70', text: '#FFFFFF', muted: '#B9C5E4' },
  daylight: { bg: '#FFFFFF', panel: '#F1F4F8', line: '#D5DBE4', text: '#111827', muted: '#4B5563' },
};

/** The business colour behind the number being called, made to stand out from the screen. */
export function callColours(brand: string | null | undefined, bg: string): { fill: string; text: string } {
  const { brandSolid, brandFg } = buildBrandTheme(brand);
  if (getContrastRatio(brandSolid, bg) >= 2) return { fill: brandSolid, text: brandFg };
  const onDark = getContrastRatio('#FFFFFF', bg) > 4.5;
  const fill = ensureContrastAgainst(brandSolid, bg, onDark ? '#FFFFFF' : '#0F172A', 5);
  return { fill, text: onDark ? '#0F172A' : '#FFFFFF' };
}
