export type SupportedLandingCurrency = 'USD' | 'ZAR' | 'INR' | 'GBP';
export type BusinessRecommenderKey = 'starter' | 'growth' | 'enterprise';

export interface BackendPublicPlan {
  id: string;
  name: string;
  type?: string;
  description: string;
  price: number; // minor units (e.g., cents / paise)
  annualPrice: number; // minor units total per year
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

export const CURRENCY_OPTIONS: Array<{
  code: SupportedLandingCurrency;
  label: string;
  symbol: string;
}> = [
  { code: 'USD', label: 'USD ($)', symbol: '$' },
  { code: 'ZAR', label: 'ZAR (R)', symbol: 'R' },
  { code: 'INR', label: 'INR (₹)', symbol: '₹' },
  { code: 'GBP', label: 'GBP (£)', symbol: '£' },
];

export const CURRENCY_SYMBOLS: Record<string, string> = {
  USD: '$',
  ZAR: 'R',
  INR: '₹',
  GBP: '£',
  EUR: '€',
};

export function mapCountryToCurrency(countryIso?: string | null): SupportedLandingCurrency {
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
  return (
    process.env.NEXT_PUBLIC_API_URL ||
    process.env.NEXT_PUBLIC_BACKEND_URL ||
    'http://localhost:3000'
  ).replace(/\/$/, '');
}

/**
 * Fetches active plans priced for the requested currency from `/public/plans?currency=...`.
 * Returns null if the backend is unreachable so callers can retain fallback or cached plans.
 */
export async function fetchPublicPlansForCurrency(
  currency: SupportedLandingCurrency,
  signal?: AbortSignal
): Promise<BackendPublicPlan[] | null> {
  try {
    const res = await fetch(
      `${getApiBaseUrl()}/public/plans?currency=${encodeURIComponent(currency)}`,
      {
        method: 'GET',
        headers: { Accept: 'application/json' },
        signal,
      }
    );
    if (!res.ok) return null;
    const data = (await res.json()) as BackendPublicPlan[];
    if (!Array.isArray(data) || data.length === 0) return null;
    return data.slice().sort((a, b) => (a.price ?? 0) - (b.price ?? 0));
  } catch {
    return null;
  }
}

export function mapPlanToRecommenderKey(plan: BackendPublicPlan, index: number, total: number): BusinessRecommenderKey {
  const type = (plan.type || '').toUpperCase();
  const name = (plan.name || '').toLowerCase();
  if (type === 'FREE' || type === 'BASIC' || name.includes('starter') || name.includes('basic')) {
    return 'starter';
  }
  if (type === 'ENTERPRISE' || type === 'PLUS' || name.includes('enterprise')) {
    return 'enterprise';
  }
  if (type === 'GROWTH' || name.includes('growth')) {
    return 'growth';
  }
  if (index === 0) return 'starter';
  if (index === total - 1) return 'enterprise';
  return 'growth';
}

export const FALLBACK_PLANS_BY_CURRENCY: Record<SupportedLandingCurrency, BackendPublicPlan[]> = {
  USD: [
    {
      id: 'starter',
      type: 'BASIC',
      name: 'Starter',
      description: 'Solo doctor, independent barber/stylist, small repair shop, or testing Qmova at 1 desk.',
      price: 0,
      annualPrice: 0,
      currency: 'USD',
      limits: { maxLocations: 1, maxStaff: 2, dailyTicketCap: 75 },
    },
    {
      id: 'growth',
      type: 'GROWTH',
      name: 'Growth',
      description: 'Busy clinic, dental practice, salon/barbershop, school admissions desk, or active cafe/restaurant.',
      price: 2900,
      annualPrice: 27600,
      currency: 'USD',
      limits: { maxLocations: 1, maxStaff: 15, dailyTicketCap: 2500 },
    },
    {
      id: 'enterprise',
      type: 'ENTERPRISE',
      name: 'Business & Enterprise',
      description: 'Big hospital, multi-department medical center, university campus, or multi-branch franchise.',
      price: 9900,
      annualPrice: 94800,
      currency: 'USD',
      limits: { maxLocations: 10, maxStaff: 9999, dailyTicketCap: 100000 },
    },
  ],
  ZAR: [
    {
      id: 'starter',
      type: 'BASIC',
      name: 'Starter',
      description: 'Solo doctor, independent barber/stylist, small repair shop, or testing Qmova at 1 desk.',
      price: 0,
      annualPrice: 0,
      currency: 'ZAR',
      limits: { maxLocations: 1, maxStaff: 2, dailyTicketCap: 75 },
    },
    {
      id: 'growth',
      type: 'GROWTH',
      name: 'Growth',
      description: 'Busy clinic, dental practice, salon/barbershop, school admissions desk, or active cafe/restaurant.',
      price: 39900,
      annualPrice: 382800,
      currency: 'ZAR',
      limits: { maxLocations: 1, maxStaff: 15, dailyTicketCap: 2500 },
    },
    {
      id: 'enterprise',
      type: 'ENTERPRISE',
      name: 'Business & Enterprise',
      description: 'Big hospital, multi-department medical center, university campus, or multi-branch franchise.',
      price: 129900,
      annualPrice: 1246800,
      currency: 'ZAR',
      limits: { maxLocations: 10, maxStaff: 9999, dailyTicketCap: 100000 },
    },
  ],
  INR: [
    {
      id: 'starter',
      type: 'BASIC',
      name: 'Starter',
      description: 'Solo doctor, independent barber/stylist, small repair shop, or testing Qmova at 1 desk.',
      price: 0,
      annualPrice: 0,
      currency: 'INR',
      limits: { maxLocations: 1, maxStaff: 2, dailyTicketCap: 75 },
    },
    {
      id: 'growth',
      type: 'GROWTH',
      name: 'Growth',
      description: 'Busy clinic, dental practice, salon/barbershop, school admissions desk, or active cafe/restaurant.',
      price: 149900,
      annualPrice: 1438800,
      currency: 'INR',
      limits: { maxLocations: 1, maxStaff: 15, dailyTicketCap: 2500 },
    },
    {
      id: 'enterprise',
      type: 'ENTERPRISE',
      name: 'Business & Enterprise',
      description: 'Big hospital, multi-department medical center, university campus, or multi-branch franchise.',
      price: 499900,
      annualPrice: 4798800,
      currency: 'INR',
      limits: { maxLocations: 10, maxStaff: 9999, dailyTicketCap: 100000 },
    },
  ],
  GBP: [
    {
      id: 'starter',
      type: 'BASIC',
      name: 'Starter',
      description: 'Solo doctor, independent barber/stylist, small repair shop, or testing Qmova at 1 desk.',
      price: 0,
      annualPrice: 0,
      currency: 'GBP',
      limits: { maxLocations: 1, maxStaff: 2, dailyTicketCap: 75 },
    },
    {
      id: 'growth',
      type: 'GROWTH',
      name: 'Growth',
      description: 'Busy clinic, dental practice, salon/barbershop, school admissions desk, or active cafe/restaurant.',
      price: 2400,
      annualPrice: 22800,
      currency: 'GBP',
      limits: { maxLocations: 1, maxStaff: 15, dailyTicketCap: 2500 },
    },
    {
      id: 'enterprise',
      type: 'ENTERPRISE',
      name: 'Business & Enterprise',
      description: 'Big hospital, multi-department medical center, university campus, or multi-branch franchise.',
      price: 7900,
      annualPrice: 75600,
      currency: 'GBP',
      limits: { maxLocations: 10, maxStaff: 9999, dailyTicketCap: 100000 },
    },
  ],
};
