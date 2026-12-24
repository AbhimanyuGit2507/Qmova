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

export interface MoatCardSpec {
  icon: "whatsapp" | "tv" | "copilot" | "reviews" | "chat" | "booking";
  title: string;
  stat?: string;
  body: string;
}

export interface ProofStatSpec {
  stat: string;
  label: string;
  source: string;
  url: string;
}

export interface DeskViewSpec {
  badge: string;
  title: string;
  roles: string[];
  summary: string;
  features: string[];
}

export interface LegacyComparisonSpec {
  title: string;
  lede: string;
  legacyTitle: string;
  legacyPoints: string[];
  qmovaPoints: string[];
}

export interface IndustryPack {
  slug: string;
  navName: string;
  /** Card image for lists of industries. */
  card: string;
  /** Checked by tests: the title is at most 62 characters, the description 110 to 160. */
  seo: { title: string; description: string; keywords: string[] };
  /** The headline says what the product is for this trade. The picture beside it is the scene in the page file. */
  hero: { title: string; lede: string; note: string; label: string };
  /** One real day, before and after. */
  day: {
    title: string;
    photo: string;
    alt: string;
    objectPosition?: string;
    rows: { time: string; before: string; after: string }[];
  };
  /** The visit used by the pictures here and on the features page. */
  journey: { name: string; kind: StageKind; who: string }[];
  jobs: { title: string; lede: string; items: { title: string; body: string; picture: PictureKey; points: string[] }[] };
  /** The kinds of business this page is for, each with the steps of one visit. */
  kinds: { title: string; lede: string; photo: string; alt: string; objectPosition?: string; items: { name: string; note: string; steps: string[] }[] };
  estimators: EstimatorSpec[];
  /** Smaller things that come with it. `plan` names the plan it starts on when that is not the smallest. */
  extras: { title: string; body: string; plan?: "Growth" | "Plus" | "Enterprise" }[];
  /** What a buyer in this trade might assume it does, and it does not. */
  limits: string[];
  questions: { q: string; a: string }[];
  guides?: { href: string; title: string }[];
  start: { template: string; steps: [string, string, string] };
  plan: { tier: "basic" | "growth" | "plus" | "enterprise"; why: string; talkToSales?: boolean };
  finalCta: { title: string; body: string; still: string };
  /** Point the second hero button to the try-it-yourself demo, which is set in a clinic. */
  demoLink?: boolean;
  demo: Demo;
}
