/**
 * Canonical SaaS Plan features, quotas, and tier helpers shared across
 * backend services, Super Admin, and Tenant frontend gating.
 */

export type PlanFeatureCategory =
  | 'Core Platform'
  | 'Messaging & AI'
  | 'Branding & Experience'
  | 'Analytics & Integrations';

export type PlanFeatureKey =
  | 'walkInQr'
  | 'onlinePortal'
  | 'checkout'
  | 'tvDisplay'
  | 'emailTracking'
  | 'whatsappChat'
  | 'whatsappChatbot'
  | 'textToSpeech'
  | 'customBranding'
  | 'whiteLabeling'
  | 'customDomain'
  | 'poweredByBadge'
  | 'reviewAuditing'
  | 'emailMarketing'
  | 'crossBranchAnalytics'
  | 'crmWebhooks'
  | 'apiAccess';

export interface PlanFeatureMeta {
  id: PlanFeatureKey;
  label: string;
  description: string;
  category: PlanFeatureCategory;
}

export const PLAN_FEATURE_CATALOG: PlanFeatureMeta[] = [
  // Core Platform
  {
    id: 'walkInQr',
    label: 'Walk-ins join by QR code',
    description: 'Self-service QR code queue check-in at entrances and kiosks.',
    category: 'Core Platform',
  },
  {
    id: 'onlinePortal',
    label: 'Online booking page',
    description: 'Public branded booking and virtual queue portal for customers.',
    category: 'Core Platform',
  },
  {
    id: 'checkout',
    label: 'Deposits and payments',
    description: 'Collect deposits, fees, and service payments during booking or counter checkout.',
    category: 'Core Platform',
  },
  {
    id: 'tvDisplay',
    label: 'Waiting-room TV screen',
    description: 'Real-time lobby waiting-room screen with live ticket callouts.',
    category: 'Core Platform',
  },
  {
    id: 'emailTracking',
    label: 'Email confirmations and reminders',
    description: 'Automated booking confirmations, reminders, and email delivery tracking.',
    category: 'Core Platform',
  },

  // Messaging & AI
  {
    id: 'whatsappChat',
    label: 'WhatsApp inbox for your team',
    description: 'Two-way WhatsApp inbox and real-time staff-to-customer messaging.',
    category: 'Messaging & AI',
  },
  {
    id: 'whatsappChatbot',
    label: 'WhatsApp assistant that takes bookings',
    description: 'Automated AI assistant handling WhatsApp bookings and queue status inquiries.',
    category: 'Messaging & AI',
  },
  {
    id: 'textToSpeech',
    label: 'Spoken calls on the TV',
    description: 'Automated text-to-speech announcements when calling tickets on TV displays.',
    category: 'Messaging & AI',
  },

  // Branding & Experience
  {
    id: 'customBranding',
    label: 'Your logo and colours',
    description: 'Custom logo, brand colors, UI portal templates, and white-label badge removal.',
    category: 'Branding & Experience',
  },
  {
    id: 'whiteLabeling',
    label: 'No Qmova branding anywhere',
    description: 'Remove platform branding across customer portals, emails, and displays.',
    category: 'Branding & Experience',
  },
  {
    id: 'customDomain',
    label: 'Your own web and email address',
    description: 'Send notifications from your own verified domain (DKIM/SPF) and custom host.',
    category: 'Branding & Experience',
  },
  {
    id: 'poweredByBadge',
    label: 'Show "Powered by" Badge',
    description: 'Displays the platform attribution badge on Basic-tier public pages.',
    category: 'Branding & Experience',
  },

  // Analytics & Integrations
  {
    id: 'reviewAuditing',
    label: 'Review requests and low-rating alerts',
    description: 'Ask for feedback after a visit, link to your Google page, and alert a manager after a poor rating or a long wait.',
    category: 'Analytics & Integrations',
  },
  {
    id: 'emailMarketing',
    label: 'Email news to your customers',
    description: 'Customers agree to get news when they join or book. Send them offers and updates by email.',
    category: 'Messaging & AI',
  },
  {
    id: 'crossBranchAnalytics',
    label: 'Compare your branches',
    description: 'Compare waiting times and visits between your branches.',
    category: 'Analytics & Integrations',
  },
  {
    id: 'crmWebhooks',
    label: 'Updates sent to your other software',
    description: 'Tell another system when a visit or booking is made, moved or finished.',
    category: 'Analytics & Integrations',
  },
  {
    id: 'apiAccess',
    label: 'API',
    description: 'API keys to read, add and cancel visits from your own software.',
    category: 'Analytics & Integrations',
  },
];

export type PlanFeatures = Partial<Record<PlanFeatureKey, boolean>> & {
  [key: string]: boolean | undefined;
};

export interface PlanLimits {
  maxLocations: number;
  maxServices: number;
  maxStaff: number;
  maxQueues: number;
  maxTokens: number; // daily ticket cap (alias of dailyTicketCap / maxVisits)
  dailyTicketCap?: number;
  trialTotalCap?: number | null;
  maxJourneyStages?: number | null;
  /** Email news a month; see NEWS_PER_MONTH when a plan does not say. */
  marketingEmailsPerMonth?: number;
}

export type CanonicalPlanTier = 'trial' | 'basic' | 'growth' | 'plus' | 'enterprise';

export const DEFAULT_PLAN_LIMITS: PlanLimits = {
  maxLocations: 1,
  maxServices: 5,
  maxStaff: 3,
  maxQueues: 5,
  maxTokens: 100,
  dailyTicketCap: 100,
  trialTotalCap: null,
  maxJourneyStages: null,
};

export function resolvePlanTier(planName?: string | null, planType?: string | null): CanonicalPlanTier {
  const t = (planType || '').toUpperCase().trim();
  if (t === 'TRIAL') return 'trial';
  if (t === 'BASIC' || t === 'STARTER' || t === 'FREE') return 'basic';
  if (t === 'GROWTH' || t === 'STANDARD') return 'growth';
  if (t === 'PLUS' || t === 'PRO' || t === 'PREMIUM') return 'plus';
  if (t === 'ENTERPRISE') return 'enterprise';

  const n = (planName || '').toLowerCase();
  if (n.includes('enterprise')) return 'enterprise';
  if (n.includes('plus')) return 'plus';
  if (n.includes('growth')) return 'growth';
  if (n.includes('pro') || n.includes('premium')) return 'plus';
  if (n.includes('trial')) return 'trial';
  if (n.includes('basic') || n.includes('standard') || n.includes('starter')) return 'basic';
  return 'basic';
}

export function normalizePlanLimits(
  rawLimits: unknown,
  planRow?: { maxQueues?: number | null; maxVisits?: number | null; maxServices?: number | null } | null,
): PlanLimits {
  let obj: Record<string, unknown> = {};
  if (typeof rawLimits === 'string') {
    try {
      obj = JSON.parse(rawLimits) as Record<string, unknown>;
    } catch {
      obj = {};
    }
  } else if (rawLimits && typeof rawLimits === 'object') {
    obj = rawLimits as Record<string, unknown>;
  }

  const num = (v: unknown): number | undefined => {
    if (v === null || v === undefined || v === '') return undefined;
    const n = Number(v);
    return Number.isFinite(n) ? n : undefined;
  };

  const maxLocations = num(obj.maxLocations) ?? DEFAULT_PLAN_LIMITS.maxLocations;
  const maxServices =
    num(obj.maxServices) ?? num(planRow?.maxServices) ?? num(obj.maxQueues) ?? DEFAULT_PLAN_LIMITS.maxServices;
  const maxQueues =
    num(obj.maxQueues) ?? num(planRow?.maxQueues) ?? num(obj.maxServices) ?? DEFAULT_PLAN_LIMITS.maxQueues;
  const maxStaff = num(obj.maxStaff) ?? num(obj.maxMembers) ?? DEFAULT_PLAN_LIMITS.maxStaff;
  const maxTokens =
    num(obj.dailyTicketCap) ??
    num(obj.maxTokens) ??
    num(obj.maxVisits) ??
    num(planRow?.maxVisits) ??
    DEFAULT_PLAN_LIMITS.maxTokens;
  const trialTotalCap =
    obj.trialTotalCap === null ? null : num(obj.trialTotalCap) ?? null;
  const maxJourneyStages =
    obj.maxJourneyStages === null ? null : num(obj.maxJourneyStages) ?? null;

  return {
    maxLocations,
    maxServices,
    maxStaff,
    maxQueues,
    maxTokens,
    dailyTicketCap: maxTokens,
    trialTotalCap,
    maxJourneyStages,
    marketingEmailsPerMonth: num(obj.marketingEmailsPerMonth),
  };
}

/** A plan's limits in plain words, for pricing cards. Zero or none means no limit. */
export function describePlanLimits(rawLimits: unknown): string[] {
  const limits = normalizePlanLimits(rawLimits);
  const line = (n: number | null | undefined, one: string, many: string): string => {
    if (!n || n <= 0) return `Unlimited ${many}`;
    return n === 1 ? `1 ${one}` : `${n.toLocaleString('en-US')} ${many}`;
  };
  return [
    line(limits.maxLocations, 'branch', 'branches'),
    line(limits.maxServices, 'service', 'services'),
    line(limits.maxQueues, 'line', 'lines'),
    line(limits.maxStaff, 'staff member', 'staff members'),
    line(limits.maxTokens, 'ticket a day', 'tickets a day'),
    line(limits.maxJourneyStages, 'stage per visit', 'stages per visit'),
    ...(limits.marketingEmailsPerMonth
      ? [line(limits.marketingEmailsPerMonth, 'email with news a month', 'emails with news a month')]
      : []),
  ];
}

/** One plan in the default catalog. Prices are minor units in `currency`. */
export interface DefaultPlan {
  name: string;
  description: string;
  type: 'TRIAL' | 'BASIC' | 'GROWTH' | 'PLUS' | 'ENTERPRISE';
  price: number;
  annualPrice: number;
  currency: string;
  trialDays: number;
  sortOrder: number;
  features: PlanFeatures;
  limits: Partial<PlanLimits>;
}

/**
 * The plans a fresh install starts with, and what the public pricing pages show when the
 * backend cannot be reached. Super admins can edit plans later; the live list always wins.
 */
export const DEFAULT_PLAN_CATALOG: DefaultPlan[] = [
  {
    name: 'Free Trial (14 Days)',
    description:
      '14-day free trial mirroring Growth features with 1 location and 50 tickets/day cap (700 total).',
    type: 'TRIAL',
    price: 0,
    annualPrice: 0,
    currency: 'ZAR',
    trialDays: 14,
    sortOrder: 0,
    features: {
      walkInQr: true,
      onlinePortal: true,
      checkout: true,
      tvDisplay: true,
      emailTracking: true,
      poweredByBadge: false,
      customBranding: true,
      textToSpeech: true,
      whatsappChatbot: true,
      whatsappChat: true,
      reviewAuditing: true,
      emailMarketing: true,
      crossBranchAnalytics: false,
      whiteLabeling: false,
      crmWebhooks: false,
      apiAccess: false,
      customDomain: false,
    },
    limits: {
      maxLocations: 1,
      maxServices: 15,
      maxStaff: 10,
      maxQueues: 15,
      marketingEmailsPerMonth: 100,
      maxTokens: 50,
      dailyTicketCap: 50,
      trialTotalCap: 700,
      maxJourneyStages: null,
    },
  },
  {
    name: 'Basic (Small Business)',
    description:
      'One barber, one doctor or a small takeaway.',
    type: 'BASIC',
    price: 69900,
    annualPrice: 699000,
    currency: 'ZAR',
    trialDays: 0,
    sortOrder: 1,
    features: {
      walkInQr: true,
      onlinePortal: true,
      checkout: true,
      tvDisplay: true,
      emailTracking: true,
      poweredByBadge: true,
      customBranding: false,
      textToSpeech: false,
      whatsappChatbot: false,
      whatsappChat: false,
      reviewAuditing: false,
      emailMarketing: false,
      crossBranchAnalytics: false,
      whiteLabeling: false,
      crmWebhooks: false,
      apiAccess: false,
      customDomain: false,
    },
    limits: {
      maxLocations: 1,
      maxServices: 3,
      maxStaff: 3,
      maxQueues: 3,
      maxTokens: 1000,
      dailyTicketCap: 1000,
      maxJourneyStages: 3,
    },
  },
  {
    name: 'Growth (Busy Venue)',
    description:
      'A busy clinic, salon, restaurant or workshop.',
    type: 'GROWTH',
    price: 139900,
    annualPrice: 1399000,
    currency: 'ZAR',
    trialDays: 0,
    sortOrder: 2,
    features: {
      walkInQr: true,
      onlinePortal: true,
      checkout: true,
      tvDisplay: true,
      emailTracking: true,
      poweredByBadge: false,
      customBranding: true,
      textToSpeech: true,
      whatsappChatbot: true,
      whatsappChat: true,
      reviewAuditing: true,
      emailMarketing: true,
      crossBranchAnalytics: false,
      whiteLabeling: false,
      crmWebhooks: false,
      apiAccess: false,
      customDomain: false,
    },
    limits: {
      maxLocations: 1,
      maxServices: 15,
      maxStaff: 10,
      maxQueues: 15,
      marketingEmailsPerMonth: 2000,
      maxTokens: 2500,
      dailyTicketCap: 2500,
      maxJourneyStages: null,
    },
  },
  {
    name: 'Plus (Multi-Branch)',
    description:
      'Two or three branches, or a group practice.',
    type: 'PLUS',
    price: 249900,
    annualPrice: 2499000,
    currency: 'ZAR',
    trialDays: 0,
    sortOrder: 3,
    features: {
      walkInQr: true,
      onlinePortal: true,
      checkout: true,
      tvDisplay: true,
      emailTracking: true,
      poweredByBadge: false,
      customBranding: true,
      textToSpeech: true,
      whatsappChatbot: true,
      whatsappChat: true,
      reviewAuditing: true,
      emailMarketing: true,
      crossBranchAnalytics: true,
      whiteLabeling: true,
      crmWebhooks: true,
      apiAccess: false,
      customDomain: false,
    },
    limits: {
      maxLocations: 3,
      maxServices: 30,
      maxStaff: 25,
      maxQueues: 30,
      marketingEmailsPerMonth: 10000,
      maxTokens: 10000,
      dailyTicketCap: 10000,
      maxJourneyStages: null,
    },
  },
  {
    name: 'Enterprise (Network)',
    description:
      'Hospitals, government offices and national chains.',
    type: 'ENTERPRISE',
    price: 499900,
    annualPrice: 4999000,
    currency: 'ZAR',
    trialDays: 0,
    sortOrder: 4,
    features: {
      walkInQr: true,
      onlinePortal: true,
      checkout: true,
      tvDisplay: true,
      emailTracking: true,
      poweredByBadge: false,
      customBranding: true,
      textToSpeech: true,
      whatsappChatbot: true,
      whatsappChat: true,
      reviewAuditing: true,
      emailMarketing: true,
      crossBranchAnalytics: true,
      whiteLabeling: true,
      crmWebhooks: true,
      apiAccess: true,
      customDomain: true,
    },
    limits: {
      maxLocations: 10,
      maxServices: 100,
      maxStaff: 9999,
      maxQueues: 100,
      marketingEmailsPerMonth: 50000,
      maxTokens: 100000,
      dailyTicketCap: 100000,
      maxJourneyStages: null,
    },
  },
];

/** Paid tiers a visitor can pick on /pricing; carried as `?plan=` through sign-up. */
export const SIGNUP_PLAN_TIERS = ['basic', 'growth', 'plus', 'enterprise'] as const;
export type SignupPlanTier = (typeof SIGNUP_PLAN_TIERS)[number];

/** Returns the tier when `value` names one (any case), otherwise null. */
export function parseSignupPlan(value: unknown): SignupPlanTier | null {
  if (typeof value !== 'string') return null;
  const v = value.trim().toLowerCase();
  return (SIGNUP_PLAN_TIERS as readonly string[]).includes(v) ? (v as SignupPlanTier) : null;
}

/** ISO-3166 alpha-2 codes for the 27 EU member states (mapped to EUR). */
export const EU_COUNTRY_CODES = new Set([
  'AT', 'BE', 'BG', 'HR', 'CY', 'CZ', 'DK', 'EE', 'FI', 'FR',
  'DE', 'GR', 'HU', 'IE', 'IT', 'LV', 'LT', 'LU', 'MT', 'NL',
  'PL', 'PT', 'RO', 'SK', 'SI', 'ES', 'SE',
]);

export interface RegionalMarket {
  currency: 'ZAR' | 'INR' | 'USD' | 'EUR';
  regionLabel: string;
  taxLabel: string;
  countryHint: string;
}

/** Checkout charges the listed price and adds nothing, so say exactly that. */
const PRICE_IS_TOTAL = 'The price shown is what you pay. Nothing is added at checkout.';

/** Supported localized SaaS markets. */
export const REGIONAL_MARKETS: RegionalMarket[] = [
  { currency: 'ZAR', regionLabel: 'South Africa', taxLabel: PRICE_IS_TOTAL, countryHint: 'ZA' },
  { currency: 'INR', regionLabel: 'India', taxLabel: PRICE_IS_TOTAL, countryHint: 'IN' },
  { currency: 'USD', regionLabel: 'United States & Global', taxLabel: PRICE_IS_TOTAL, countryHint: 'US' },
  { currency: 'EUR', regionLabel: 'Europe', taxLabel: PRICE_IS_TOTAL, countryHint: 'EU' },
];

export const CURRENCY_TAX_LABELS: Record<string, string> = Object.fromEntries(
  REGIONAL_MARKETS.map((m) => [m.currency, m.taxLabel]),
);

/** Map an ISO-3166 country code to the best supported pricing currency. */
export function mapCountryToRegionalCurrency(countryIso?: string | null): string {
  const iso = (countryIso || '').trim().toUpperCase();
  if (iso === 'ZA') return 'ZAR';
  if (iso === 'IN') return 'INR';
  if (EU_COUNTRY_CODES.has(iso)) return 'EUR';
  if (iso === 'GB' || iso === 'UK') return 'EUR';
  return 'USD';
}

export interface RegionalPriceEntry {
  currency: string;
  monthlyPrice: number;
  annualPrice: number;
}

/**
 * Default psychological PPP pricing (integer minor units; 2 months free on yearly).
 * Used to seed fresh installs and power one-click Super Admin presets.
 */
export const DEFAULT_REGIONAL_PRICES: Record<SignupPlanTier, RegionalPriceEntry[]> = {
  basic: [
    { currency: 'INR', monthlyPrice: 199900, annualPrice: 1999000 },
    { currency: 'USD', monthlyPrice: 4900, annualPrice: 49000 },
    { currency: 'EUR', monthlyPrice: 4900, annualPrice: 49000 },
  ],
  growth: [
    { currency: 'INR', monthlyPrice: 399900, annualPrice: 3999000 },
    { currency: 'USD', monthlyPrice: 9900, annualPrice: 99000 },
    { currency: 'EUR', monthlyPrice: 8900, annualPrice: 89000 },
  ],
  plus: [
    { currency: 'INR', monthlyPrice: 799900, annualPrice: 7999000 },
    { currency: 'USD', monthlyPrice: 19900, annualPrice: 199000 },
    { currency: 'EUR', monthlyPrice: 17900, annualPrice: 179000 },
  ],
  enterprise: [
    { currency: 'INR', monthlyPrice: 1499900, annualPrice: 14999000 },
    { currency: 'USD', monthlyPrice: 39900, annualPrice: 399000 },
    { currency: 'EUR', monthlyPrice: 34900, annualPrice: 349000 },
  ],
};
