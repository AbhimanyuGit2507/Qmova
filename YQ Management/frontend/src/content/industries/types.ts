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
  day: { time: string; before: string; after: string }[];
  journey: { name: string; kind: StageKind; who: string }[];
  jobs: { title: string; body: string; picture: PictureKey; points: string[] }[];
  estimators: EstimatorSpec[];
  statement: string;
  objections: { q: string; a: string }[];
  replaces: { old: string; with: string }[];
  start: { template: string; steps: [string, string, string] };
  plan: { tier: "basic" | "growth" | "plus" | "enterprise"; why: string; talkToSales?: boolean };
  finalCta: { title: string; still?: string };
  demo: Demo;
  /** Card image for lists of industries. */
  card: string;
}
