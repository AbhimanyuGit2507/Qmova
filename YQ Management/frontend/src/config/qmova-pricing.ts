import { DEFAULT_PLAN_CATALOG, resolvePlanTier, type CanonicalPlanTier } from '@yq/shared';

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
  const iso = (countryIso || '').toUpperCase();
  if (iso === 'ZA') return 'ZAR';
  if (iso === 'IN') return 'INR';
  if (iso === 'GB' || iso === 'UK') return 'GBP';
  return 'USD';
}

export function formatLandingAmount(minorAmount: number, currency: string): string {
  const code = (currency || 'USD').toUpperCase();
  const symbol = CURRENCY_SYMBOLS[code] ?? `${code} `;
  const major = Math.round((Number(minorAmount) || 0) / 100);
  return `${symbol}${major.toLocaleString('en-US')}`;
}

export function getApiBaseUrl(): string {
  return (process.env.NEXT_PUBLIC_API_URL || process.env.NEXT_PUBLIC_BACKEND_URL || 'http://localhost:3000').replace(
    /\/$/,
    '',
  );
}

export const planTier = (plan: Pick<BackendPublicPlan, 'name' | 'type'>) => resolvePlanTier(plan.name, plan.type);

/** The same catalog the backend seeds, used when `/public/plans` cannot be reached. */
export const FALLBACK_PLANS: BackendPublicPlan[] = DEFAULT_PLAN_CATALOG.map((p) => ({
  id: p.type.toLowerCase(),
  name: p.name,
  type: p.type,
  description: p.description,
  price: p.price,
  annualPrice: p.annualPrice,
  currency: p.currency,
  availableCurrencies: [p.currency],
  features: p.features as Record<string, boolean>,
  limits: p.limits as BackendPublicPlan['limits'],
}));

/** Paid tiers only, one per tier, in tier order. */
export function publicTiers(plans: BackendPublicPlan[]): BackendPublicPlan[] {
  const byTier = new Map<PublicTier, BackendPublicPlan>();
  for (const plan of plans) {
    const tier = planTier(plan);
    if (tier !== 'trial' && !byTier.has(tier)) byTier.set(tier, plan);
  }
  return PUBLIC_TIERS.flatMap((t) => byTier.get(t) ?? []);
}

/** Active plans priced in `currency` when a price exists; null when the backend is unreachable. */
export async function fetchPublicPlans(currency?: string, signal?: AbortSignal): Promise<BackendPublicPlan[] | null> {
  try {
    const qs = currency ? `?currency=${encodeURIComponent(currency)}` : '';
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
