import {
  CURRENCY_TAX_LABELS,
  DEFAULT_PLAN_CATALOG,
  DEFAULT_REGIONAL_PRICES,
  REGIONAL_MARKETS,
  mapCountryToRegionalCurrency,
  parseSignupPlan,
  resolvePlanTier,
  type CanonicalPlanTier,
} from '@yq/shared';

export { CURRENCY_TAX_LABELS, REGIONAL_MARKETS };

/** Persisted key for a visitor's manual pricing region choice. */
export const PRICING_CURRENCY_KEY = 'qmova_pricing_currency';

/** A plan as `/public/plans` returns it. Prices are minor units in `currency`. */
export interface BackendPublicPlan {
  id: string;
  name: string;
  type?: string;
  description: string;
  price: number;
  annualPrice: number;
  currency: string;
  availableCurrencies?: string[];
  features?: Record<string, boolean>;
  limits?: {
    maxServices?: number;
    maxLocations?: number;
    maxStaff?: number;
    maxTokens?: number;
    dailyTicketCap?: number;
    maxJourneyStages?: number | null;
  };
}

/** The paid tiers, in order. The free trial is a note on the page, not a card. */
export type PublicTier = Exclude<CanonicalPlanTier, 'trial'>;
export const PUBLIC_TIERS: PublicTier[] = ['basic', 'growth', 'plus', 'enterprise'];

export const CURRENCY_SYMBOLS: Record<string, string> = {
  USD: '$',
  ZAR: 'R',
  INR: '₹',
  GBP: '£',
  EUR: '€',
};

export function mapCountryToCurrency(countryIso?: string | null): string {
  return mapCountryToRegionalCurrency(countryIso);
}

export function formatLandingAmount(minorAmount: number, currency: string): string {
  const code = (currency || 'USD').toUpperCase();
  const symbol = CURRENCY_SYMBOLS[code] ?? `${code} `;
  const major = Math.round((Number(minorAmount) || 0) / 100);
  const locale = code === 'INR' ? 'en-IN' : 'en-US';
  return `${symbol}${major.toLocaleString(locale)}`;
}

export function getApiBaseUrl(): string {
  return (process.env.NEXT_PUBLIC_API_URL || process.env.NEXT_PUBLIC_BACKEND_URL || 'http://localhost:3000').replace(
    /\/$/,
    '',
  );
}

export const planTier = (plan: Pick<BackendPublicPlan, 'name' | 'type'>) => resolvePlanTier(plan.name, plan.type);

/** Descriptions older databases were seeded with. Edited ones are left alone. */
const FIRST_DESCRIPTIONS = new Set([
  'Solo barbers, single-doctor clinics, small takeaways (Under 100 tickets/day).',
  'High-throughput QSRs, large multi-doctor clinics, auto centers (100–500 tickets/day).',
  'Regional chains, franchise groups with 2-3 outlets, medical groups.',
  'Hospital networks, government centers, national franchises.',
]);

/** Who a plan is for, in plain words. */
export function planAudience(plan: Pick<BackendPublicPlan, 'name' | 'type' | 'description'>): string {
  if (!FIRST_DESCRIPTIONS.has(plan.description)) return plan.description;
  const tier = planTier(plan);
  return DEFAULT_PLAN_CATALOG.find((p) => parseSignupPlan(p.type) === tier)?.description ?? plan.description;
}

/** The same catalog the backend seeds, enriched with IN/US/EU regional prices. */
export const FALLBACK_PLANS: BackendPublicPlan[] = DEFAULT_PLAN_CATALOG.map((p) => {
  const tier = parseSignupPlan(p.type);
  const extra = tier ? DEFAULT_REGIONAL_PRICES[tier].map((r) => r.currency) : [];
  return {
    id: p.type.toLowerCase(),
    name: p.name,
    type: p.type,
    description: p.description,
    price: p.price,
    annualPrice: p.annualPrice,
    currency: p.currency,
    availableCurrencies: [...new Set([p.currency, ...extra])],
    features: p.features as Record<string, boolean>,
    limits: p.limits as BackendPublicPlan['limits'],
  };
});

/** Resolve regional fallback pricing locally when the API is unreachable. */
export function resolveFallbackPlansForCurrency(currency: string): BackendPublicPlan[] {
  const wanted = currency.toUpperCase();
  return FALLBACK_PLANS.map((plan) => {
    const tier = parseSignupPlan(plan.type);
    const regional = tier ? DEFAULT_REGIONAL_PRICES[tier].find((r) => r.currency === wanted) : undefined;
    if (!regional) return plan;
    return {
      ...plan,
      currency: regional.currency,
      price: regional.monthlyPrice,
      annualPrice: regional.annualPrice,
    };
  });
}

/** Paid tiers only, one per tier, in tier order. */
export function publicTiers(plans: BackendPublicPlan[]): BackendPublicPlan[] {
  const byTier = new Map<PublicTier, BackendPublicPlan>();
  for (const plan of plans) {
    const tier = planTier(plan);
    if (tier !== 'trial' && !byTier.has(tier)) byTier.set(tier, plan);
  }
  return PUBLIC_TIERS.flatMap((t) => byTier.get(t) ?? []);
}

/** Active plans priced in `currency` (or mapped from `country`); null when unreachable. */
export async function fetchPublicPlans(
  currency?: string,
  signal?: AbortSignal,
  country?: string,
): Promise<BackendPublicPlan[] | null> {
  try {
    const params = new URLSearchParams();
    if (currency) params.set('currency', currency);
    if (country) params.set('country', country);
    const qs = params.toString() ? `?${params.toString()}` : '';
    const res = await fetch(`${getApiBaseUrl()}/public/plans${qs}`, { headers: { Accept: 'application/json' }, signal });
    if (!res.ok) return null;
    const data = (await res.json()) as BackendPublicPlan[];
    return Array.isArray(data) && data.length > 0 ? data : null;
  } catch {
    return null;
  }
}

/** Server-side load for the landing page and /pricing: live plans, or the catalog within 2s. */
export async function loadPublicPlansForPage(): Promise<BackendPublicPlan[]> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 2000);
  const live = await fetchPublicPlans(undefined, controller.signal);
  clearTimeout(timer);
  const tiers = publicTiers(live ?? []);
  return tiers.length > 0 ? tiers : publicTiers(FALLBACK_PLANS);
}
