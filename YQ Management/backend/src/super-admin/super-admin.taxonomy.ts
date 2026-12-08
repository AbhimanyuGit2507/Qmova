import { BUSINESS_CATALOG } from '../service-flow/business-catalog';

export const ALLOWED_COMPLIMENTARY_MONTHS = [1, 3, 6, 12] as const;
export type ComplimentaryDurationMonths =
  (typeof ALLOWED_COMPLIMENTARY_MONTHS)[number];

export interface CountryMeta {
  code: string;
  name: string;
}

export interface IndustryMeta {
  industryKey: string;
  industryLabel: string;
  subIndustryKey: string;
  subIndustryLabel: string;
}

export interface NumericStats {
  count: number;
  mean: number;
  median: number;
  p95: number;
  max: number;
  min: number;
}

const COUNTRY_NAMES: Record<string, string> = {
  ZA: 'South Africa',
  IN: 'India',
  US: 'United States',
  GB: 'United Kingdom',
  AE: 'United Arab Emirates',
  AU: 'Australia',
  SG: 'Singapore',
  CA: 'Canada',
  NG: 'Nigeria',
  KE: 'Kenya',
  DE: 'Germany',
  FR: 'France',
  NL: 'Netherlands',
  BR: 'Brazil',
  NZ: 'New Zealand',
  IE: 'Ireland',
  MY: 'Malaysia',
  PH: 'Philippines',
  SA: 'Saudi Arabia',
};

/** Ordered longest-prefix-first for unambiguous E.164 dialing code resolution. */
const PHONE_DIAL_PREFIXES: ReadonlyArray<{ prefix: string; code: string }> = [
  { prefix: '971', code: 'AE' },
  { prefix: '966', code: 'SA' },
  { prefix: '353', code: 'IE' },
  { prefix: '234', code: 'NG' },
  { prefix: '254', code: 'KE' },
  { prefix: '27', code: 'ZA' },
  { prefix: '91', code: 'IN' },
  { prefix: '44', code: 'GB' },
  { prefix: '61', code: 'AU' },
  { prefix: '65', code: 'SG' },
  { prefix: '64', code: 'NZ' },
  { prefix: '60', code: 'MY' },
  { prefix: '63', code: 'PH' },
  { prefix: '49', code: 'DE' },
  { prefix: '33', code: 'FR' },
  { prefix: '31', code: 'NL' },
  { prefix: '55', code: 'BR' },
  { prefix: '1', code: 'US' },
];

const TIMEZONE_TO_COUNTRY: Record<string, string> = {
  'africa/johannesburg': 'ZA',
  'asia/kolkata': 'IN',
  'asia/calcutta': 'IN',
  'asia/dubai': 'AE',
  'asia/riyadh': 'SA',
  'asia/singapore': 'SG',
  'australia/sydney': 'AU',
  'australia/melbourne': 'AU',
  'europe/london': 'GB',
  'europe/dublin': 'IE',
  'europe/berlin': 'DE',
  'europe/paris': 'FR',
  'europe/amsterdam': 'NL',
  'africa/lagos': 'NG',
  'africa/nairobi': 'KE',
  'america/new_york': 'US',
  'america/chicago': 'US',
  'america/los_angeles': 'US',
  'america/toronto': 'CA',
  'america/sao_paulo': 'BR',
  'pacific/auckland': 'NZ',
};

const BROAD_INDUSTRY_MAP: Record<string, IndustryMeta> = {
  general: {
    industryKey: 'general',
    industryLabel: 'General & Multi-Service',
    subIndustryKey: 'general',
    subIndustryLabel: 'General Workspace',
  },
  hospital: {
    industryKey: 'healthcare',
    industryLabel: 'Healthcare & Medical Services',
    subIndustryKey: 'hospital',
    subIndustryLabel: 'Clinic / Hospital',
  },
  salon: {
    industryKey: 'beauty',
    industryLabel: 'Beauty & Wellness',
    subIndustryKey: 'salon',
    subIndustryLabel: 'Salon & Studio',
  },
  bank: {
    industryKey: 'finance',
    industryLabel: 'Finance & Insurance',
    subIndustryKey: 'bank',
    subIndustryLabel: 'Bank & Advisory Branch',
  },
  visa: {
    industryKey: 'government',
    industryLabel: 'Government & Civic',
    subIndustryKey: 'visa',
    subIndustryLabel: 'Visa & Civic Center',
  },
  fastfood: {
    industryKey: 'food_beverage',
    industryLabel: 'Food & Beverage',
    subIndustryKey: 'fastfood',
    subIndustryLabel: 'Quick-Service Restaurant',
  },
  catering: {
    industryKey: 'food_beverage',
    industryLabel: 'Food & Beverage',
    subIndustryKey: 'catering',
    subIndustryLabel: 'Catering & Hospitality',
  },
  logistics: {
    industryKey: 'logistics',
    industryLabel: 'Logistics & Supply Chain',
    subIndustryKey: 'logistics',
    subIndustryLabel: 'Dispatch & Dock Operations',
  },
};

const CATALOG_SUBTYPE_LOOKUP = new Map<string, IndustryMeta>();
for (const industry of BUSINESS_CATALOG) {
  for (const sub of industry.subTypes) {
    CATALOG_SUBTYPE_LOOKUP.set(sub.key.toLowerCase(), {
      industryKey: industry.key,
      industryLabel: industry.name,
      subIndustryKey: sub.key,
      subIndustryLabel: sub.name,
    });
  }
}

/** Resolves a Tenant `businessType` slug into canonical Industry and Sub-Industry labels. */
export function resolveIndustryMeta(
  businessType?: string | null,
): IndustryMeta {
  const normalized = (businessType || 'general').trim().toLowerCase();
  if (CATALOG_SUBTYPE_LOOKUP.has(normalized)) {
    return CATALOG_SUBTYPE_LOOKUP.get(normalized)!;
  }
  if (BROAD_INDUSTRY_MAP[normalized]) {
    return BROAD_INDUSTRY_MAP[normalized];
  }
  const catalogMatch = BUSINESS_CATALOG.find(
    (c) =>
      c.key.toLowerCase() === normalized ||
      c.name.toLowerCase().includes(normalized),
  );
  if (catalogMatch) {
    return {
      industryKey: catalogMatch.key,
      industryLabel: catalogMatch.name,
      subIndustryKey: normalized,
      subIndustryLabel:
        normalized.charAt(0).toUpperCase() +
        normalized.slice(1).replace(/_/g, ' '),
    };
  }
  return {
    industryKey: normalized || 'general',
    industryLabel:
      normalized.charAt(0).toUpperCase() +
      normalized.slice(1).replace(/_/g, ' '),
    subIndustryKey: normalized || 'general',
    subIndustryLabel:
      normalized.charAt(0).toUpperCase() +
      normalized.slice(1).replace(/_/g, ' '),
  };
}

/** Resolves a Tenant's primary ISO country using explicit operatingCountries, phone prefix, then branch timezone. */
export function resolveTenantCountry(input: {
  operatingCountries?: string[] | null;
  whatsappPhone?: string | null;
  phoneCountryCode?: string | null;
  timezones?: (string | null | undefined)[];
}): CountryMeta {
  const firstCountry = (input.operatingCountries || []).find(
    (c) => c && c.trim().length > 0,
  );
  if (firstCountry) {
    const code = firstCountry.trim().toUpperCase().slice(0, 2);
    return { code, name: COUNTRY_NAMES[code] || code };
  }

  const rawPhone = (
    input.whatsappPhone ||
    input.phoneCountryCode ||
    ''
  ).replace(/\D/g, '');
  if (rawPhone) {
    const matched = PHONE_DIAL_PREFIXES.find((p) =>
      rawPhone.startsWith(p.prefix),
    );
    if (matched) {
      return {
        code: matched.code,
        name: COUNTRY_NAMES[matched.code] || matched.code,
      };
    }
  }

  for (const tz of input.timezones || []) {
    if (!tz) continue;
    const mapped = TIMEZONE_TO_COUNTRY[tz.trim().toLowerCase()];
    if (mapped) {
      return { code: mapped, name: COUNTRY_NAMES[mapped] || mapped };
    }
  }

  return { code: 'ZA', name: COUNTRY_NAMES.ZA };
}

export function getCountryName(code: string): string {
  const upper = (code || '').toUpperCase();
  return COUNTRY_NAMES[upper] || upper || 'Unknown';
}

/**
 * Adds exact calendar months, clamping to the target month's last valid day
 * (e.g., Jan 31 + 1 month -> Feb 28/29).
 */
export function addCalendarMonths(baseDate: Date, months: number): Date {
  const result = new Date(baseDate.getTime());
  const originalDay = result.getDate();
  result.setDate(1);
  result.setMonth(result.getMonth() + months);
  const lastDayOfTargetMonth = new Date(
    result.getFullYear(),
    result.getMonth() + 1,
    0,
  ).getDate();
  result.setDate(Math.min(originalDay, lastDayOfTargetMonth));
  return result;
}

export function isValidComplimentaryMonths(
  months: number,
): months is ComplimentaryDurationMonths {
  return (ALLOWED_COMPLIMENTARY_MONTHS as readonly number[]).includes(months);
}

/** Determines whether a tenant has ever used its one-time free trial. */
export function detectTrialUsage(params: {
  subscription?: {
    status?: string | null;
    trialStartDate?: Date | null;
    trialEndDate?: Date | null;
    metadata?: unknown;
    plan?: {
      type?: string | null;
      price?: number | null;
      trialDays?: number | null;
    } | null;
  } | null;
  trialAuditCount?: number;
}): boolean {
  if ((params.trialAuditCount || 0) > 0) return true;
  const sub = params.subscription;
  if (!sub) return false;
  if (sub.trialStartDate || sub.trialEndDate) return true;
  if ((sub.status || '').toUpperCase() === 'TRIAL') return true;
  if ((sub.plan?.type || '').toUpperCase() === 'TRIAL') return true;

  const meta = (sub.metadata as Record<string, unknown>) || {};
  if (meta.trialUsed === true || meta.hasUsedTrial === true) return true;
  if (typeof meta.firstTrialAt === 'string' && meta.firstTrialAt.length > 0) {
    return true;
  }

  const grantHistory = Array.isArray(meta.grantHistory)
    ? meta.grantHistory
    : [];
  if (
    grantHistory.some(
      (entry: any) =>
        String(entry?.planType || '').toUpperCase() === 'TRIAL' ||
        entry?.isTrial === true,
    )
  ) {
    return true;
  }

  return false;
}

/** Computes mean, median, p95, min, and max for a numeric array. */
export function computeNumericStats(values: number[]): NumericStats {
  if (!values || values.length === 0) {
    return { count: 0, mean: 0, median: 0, p95: 0, max: 0, min: 0 };
  }
  const sorted = [...values].sort((a, b) => a - b);
  const count = sorted.length;
  const sum = sorted.reduce((acc, v) => acc + v, 0);
  const mean = Math.round((sum / count) * 100) / 100;

  const mid = Math.floor(count / 2);
  const rawMedian =
    count % 2 === 1 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
  const median = Math.round(rawMedian * 100) / 100;

  const p95Index = Math.min(count - 1, Math.ceil(0.95 * count) - 1);
  const p95 = Math.round(sorted[p95Index] * 100) / 100;
  const max = Math.round(sorted[count - 1] * 100) / 100;
  const min = Math.round(sorted[0] * 100) / 100;

  return { count, mean, median, p95, max, min };
}

/** Formats tenure duration cleanly into a concise label such as "1y 4m" or "18d". */
export function formatTenureLabel(createdAt: Date, now = new Date()): string {
  const diffMs = Math.max(0, now.getTime() - new Date(createdAt).getTime());
  const totalDays = Math.floor(diffMs / (24 * 60 * 60 * 1000));
  if (totalDays < 30) {
    return `${Math.max(1, totalDays)}d`;
  }
  const months = Math.floor(totalDays / 30.4375);
  if (months < 12) {
    const remDays = totalDays - Math.floor(months * 30.4375);
    return remDays > 0 ? `${months}m ${remDays}d` : `${months}m`;
  }
  const years = Math.floor(months / 12);
  const remMonths = months % 12;
  return remMonths > 0 ? `${years}y ${remMonths}m` : `${years}y`;
}
