import {
  DEFAULT_PLAN_CATALOG,
  PLAN_FEATURE_CATALOG,
  describePlanLimits,
  type PlanFeatureKey,
} from '@yq/shared';
import { formatMinorCurrency } from '../../lib/currency';

export type BillingInterval = 'monthly' | 'yearly';

export interface BillingPlan {
  id: string;
  name: string;
  type?: string;
  description?: string | null;
  /** Minor units (cents) in `currency`. */
  price: number;
  annualPrice?: number | null;
  currency?: string | null;
  trialDays?: number | null;
  prices?: { currency: string; monthlyPrice: number; annualPrice: number }[];
  features?: Record<string, boolean> | string | null;
  limits?: unknown;
}

/** Features worth a line on a plan card. The rest come with every plan. */
const CARD_FEATURES: PlanFeatureKey[] = [
  'whatsappChat',
  'whatsappChatbot',
  'customBranding',
  'textToSpeech',
  'crossBranchAnalytics',
  'crmWebhooks',
  'apiAccess',
  'customDomain',
  'whiteLabeling',
];

export function isTrialPlan(plan: Pick<BillingPlan, 'price' | 'type'>): boolean {
  return plan.type === 'TRIAL' || !(plan.price > 0);
}

/**
 * What checkout will charge, in minor units: the price book first, then the
 * plan's own price. Null when the plan has no price in that currency.
 */
export function planAmount(
  plan: BillingPlan,
  interval: BillingInterval,
  currency: string,
): number | null {
  const row = plan.prices?.find((p) => p.currency === currency);
  const monthly = row
    ? row.monthlyPrice
    : (plan.currency || 'ZAR') === currency
      ? plan.price
      : null;
  if (!monthly) return null;
  if (interval === 'monthly') return monthly;
  const annual = row ? row.annualPrice : plan.annualPrice;
  return annual && annual > 0 ? annual : monthly * 12;
}

/** Whole percent saved by paying yearly, or 0. */
export function yearlySaving(plan: BillingPlan, currency: string): number {
  const monthly = planAmount(plan, 'monthly', currency);
  const yearly = planAmount(plan, 'yearly', currency);
  if (!monthly || !yearly) return 0;
  return Math.max(0, Math.floor((1 - yearly / (monthly * 12)) * 100));
}

/** Minor units as money. Cents show only when there are some, unless `exact`. */
export function formatMinor(amount: number, currency = 'ZAR', exact = false): string {
  const text = formatMinorCurrency(amount, currency);
  return exact ? text : text.replace(/\.00$/, '');
}

/** Limits and extras of a plan, straight from the plan itself. */
export function planLines(plan: BillingPlan): string[] {
  let features: Record<string, boolean> = {};
  if (typeof plan.features === 'string') {
    try {
      features = JSON.parse(plan.features) as Record<string, boolean>;
    } catch {
      features = {};
    }
  } else if (plan.features) {
    features = plan.features;
  }
  const extras = CARD_FEATURES.filter((key) => features[key]).flatMap(
    (key) => PLAN_FEATURE_CATALOG.find((f) => f.id === key)?.label ?? [],
  );
  return [...describePlanLimits(plan.limits), ...extras];
}

/** "It is part of the Plus and Enterprise plans." Empty when no paid plan has it. */
export function plansWithFeature(feature: string): string {
  const names = DEFAULT_PLAN_CATALOG.filter(
    (p) => p.type !== 'TRIAL' && (p.features as unknown as Record<string, boolean>)[feature],
  ).map((p) => p.type.charAt(0) + p.type.slice(1).toLowerCase());
  if (names.length === 0) return '';
  const last = names[names.length - 1];
  return names.length === 1
    ? `It is part of the ${last} plan.`
    : `It is part of the ${names.slice(0, -1).join(', ')} and ${last} plans.`;
}
