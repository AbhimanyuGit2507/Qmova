import type { Demo, PictureKey } from "@/components/landing/site/Pictures";

/** The product's step types, in buyer words. */
export type StageKind =
  | "arrive"
  | "service"
  | "scan"
  | "collect"
  | "wait"
  | "form"
  | "order"
  | "pay"
  | "message"
  | "leave";

export interface EstimatorField {
  key: string;
  label: string;
  /** Shown after the input, e.g. "a week". */
  unit?: string;
  /** True when the value is money in the visitor's currency. */
  money?: boolean;
  /** Labelled example value, used only when the visitor asks for examples. */
  example: number;
  min: number;
  max: number;
  step?: number;
  /** Render as a slider (percentages). */
  slider?: boolean;
}

export interface Benchmark {
  text: string;
  source: string;
  url: string;
  year: number;
}

export interface EstimatorSpec {
  title: string;
  formula: "missedVisits" | "walkAways" | "phoneTime" | "doorTime" | "messages";
  fields: EstimatorField[];
  benchmarks: Benchmark[];
}

export interface DeskViewSpec {
  badge: string;
  title: string;
  roles: string[];
  summary: string;
  features: string[];
}

export interface MoatCardSpec {
  icon: "whatsapp" | "tv" | "copilot" | "reviews" | "chat" | "booking";
  title: string;
  stat?: string;
  body: string;
}

export interface LegacyComparisonSpec {
  title: string;
  lede: string;
  legacyTitle: string;
  legacyPoints: string[];
  qmovaPoints: string[];
}

export interface HeroCarouselSlide {
  benefit: string;
  image: string;
  alt: string;
  objectPosition?: string;
  motif: { label: string; value: string; detail: string };
}

export interface ProofStatSpec {
  stat: string;
  label: string;
  source: string;
  url: string;
}

export interface ServiceJourneySpec {
  name: string;
  subtitle: string;
  ticket: string;
  stages: { name: string; kind: StageKind; who: string; phoneAlert: string }[];
}

export interface IndustryPack {
  slug: string;
  navName: string;
  noun: { customer: string; customers: string; visit: string; staff: string };
  seo: { title: string; description: string; keywords: string[] };
  hero: {
    /** Three headline lines; the last one is set in the accent. */
    lines: [string, string, string];
    lede: string;
    note: string;
    motif: { label: string; value: string; detail: string };
    /** Graded still; also the poster for the film. Omit to use the night sky alone. */
    poster?: string;
    /** Film path prefix: `${film}-1080.webm` etc. Omit until a montage exists. */
    film?: string;
    objectPosition: string;
    alt: string;
  };
  /** Optional cross-fading hero carousel with rotating benefit lines. */
  heroCarousel?: {
    eyebrow?: string;
    headline: [string, string];
    accent: string;
    subline: string;
    note: string;
    slides: HeroCarouselSlide[];
  };
  /** Compact 3-stat verified proof strip shown right under the hero. */
  proofStrip?: ProofStatSpec[];
  /** Service-specific journeys showing that each booked service follows its own stages. */
  serviceJourneys?: {
    title: string;
    lede: string;
    services: ServiceJourneySpec[];
  };
  /** Flagship high-converting section order (puts legacy savings, moats, and desks up front). */
  flagshipOrder?: boolean;
  hideSections?: Array<"day" | "gallery" | "estimators">;
  day: { time: string; before: string; after: string }[];
  journey: { name: string; kind: StageKind; who: string }[];
  desks?: {
    title: string;
    lede: string;
    serviceDesk: DeskViewSpec;
    myDesk: DeskViewSpec;
  };
  moats?: {
    title: string;
    lede: string;
    items: MoatCardSpec[];
  };
  /** Optional section heading for the capabilities block in flagshipOrder. */
  jobsHead?: { title: string; lede: string };
  jobs: { title: string; body: string; picture: PictureKey; points: string[] }[];
  vsLegacy?: LegacyComparisonSpec;
  estimators: EstimatorSpec[];
  objections: { q: string; a: string }[];
  replaces: { old: string; with: string }[];
  start: { template: string; steps: [string, string, string] };
  plan: { tier: "basic" | "growth" | "plus" | "enterprise"; why: string; talkToSales?: boolean };
  finalCta: { title: string; still?: string };
  /** Send the second hero button to the try-it-yourself demo, which is set in a clinic. */
  demoLink?: boolean;
  demo: Demo;
  /** Card image for lists of industries. */
  card: string;
  /** Editorial atmosphere gallery carousel shown on the industry page. */
  gallery?: {
    title: string;
    lede: string;
    slides: {
      src: string;
      alt: string;
      label: string;
      caption: string;
    }[];
  };
}
