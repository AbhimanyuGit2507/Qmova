import type React from "react";
import { SIGNAL } from "@/components/brand/Wordmark";

/**
 * The colours of each industry page, taken from the trade itself. Text on
 * `ground` and `accentInk` on white both keep a contrast of 4.5:1 or more.
 */
export interface Mood {
  /** Hero ground, also used behind the header. */
  ground: string;
  /** True when the hero ground is dark, so the header turns white. */
  dark?: boolean;
  /** Text colour of the whole page. */
  ink: string;
  /** Text on the hero, when it differs from `ink`. */
  heroInk?: string;
  accentInk: string;
  /** Quiet section ground. */
  tint: string;
  /** Behind product pictures. */
  stage: string;
  /** Used where a yellow button would disappear into the ground. */
  cta?: { fill: string; ink: string; hover: string };
}

export const MOODS = {
  // Clean clinic green, on the white of a floor plan.
  clinics: { ground: "#CFE8E1", ink: "#0B3533", accentInk: "#0B6E69", tint: "#EDF6F3", stage: "#0E4643" },
  // Pale corridor floor; the coloured lines do the talking.
  hospitals: { ground: "#E9ECEE", ink: "#1B2733", accentInk: "#1F5FBF", tint: "#F3F5F6", stage: "#22384F" },
  // Bottle-green barber leather and brass.
  salons: { ground: "#12382E", dark: true, ink: "#12382E", heroInk: "#F3F1E6", accentInk: "#80600F", tint: "#EEF3EF", stage: "#12382E" },
  // A dining room after dark, lit by lamps.
  restaurants: { ground: "#2B1A12", dark: true, ink: "#2F1D14", heroInk: "#FFF1DF", accentInk: "#9C4A12", tint: "#F6F0EA", stage: "#3A241A" },
  // A raspberry wristband.
  events: { ground: "#A3134B", dark: true, ink: "#3A0A20", heroInk: "#FFF3F6", accentInk: "#A3134B", tint: "#FBEEF2", stage: "#5C0A2B" },
  // Banknote blue.
  banks: { ground: "#C9D8EA", ink: "#14284B", accentInk: "#28518F", tint: "#EEF3F9", stage: "#14284B" },
  // Workshop floor markings.
  repairShops: {
    ground: "#FFD02B",
    ink: "#1D1B16",
    accentInk: "#7A5B00",
    tint: "#F4F3EF",
    stage: "#2B2924",
    cta: { fill: "#1D1B16", ink: "#FFFFFF", hover: "#3B382F" },
  },
  // Shop-window violet.
  retail: { ground: "#DDD3F7", ink: "#2B1A57", accentInk: "#5B36C9", tint: "#F4F1FC", stage: "#33206B" },
} satisfies Record<string, Mood>;

/**
 * The logo in the page's own colours. On a dark or strong hero its dot is the
 * colour of the button; on a pale one it is the page's accent.
 */
export function moodLogo(m: Mood) {
  return {
    hero: { ink: m.heroInk ?? m.ink, accent: m.cta?.fill ?? (m.dark ? SIGNAL : m.accentInk) },
    scrolled: { ink: m.ink, accent: m.accentInk },
  };
}

export interface Face {
  family: string;
  weight?: number;
  tracking?: string;
  leading?: number;
  /** Size against the shared scale, for narrow or wide faces. */
  scale?: number;
}

export function moodStyle(m: Mood, f: Face): React.CSSProperties {
  return {
    "--iv-ground": m.ground,
    "--iv-ink": m.ink,
    "--iv-hero-ink": m.heroInk ?? m.ink,
    "--iv-tint": m.tint,
    "--iv-stage": m.stage,
    "--qi-accent-ink": m.accentInk,
    ...(m.cta ? { "--iv-cta": m.cta.fill, "--iv-cta-ink": m.cta.ink, "--iv-cta-hover": m.cta.hover } : {}),
    "--iv-face": f.family,
    "--qi-display": f.family,
    "--qi-display-weight": f.weight ?? 400,
    "--iv-weight": f.weight ?? 400,
    ...(f.tracking ? { "--iv-tracking": f.tracking, "--qi-display-tracking": f.tracking } : {}),
    ...(f.leading ? { "--iv-leading": f.leading } : {}),
    ...(f.scale ? { "--iv-scale": f.scale } : {}),
  } as React.CSSProperties;
}
