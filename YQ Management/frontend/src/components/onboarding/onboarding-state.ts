import { emptyBasics, type OfferingBasics } from '@/components/offering/offering-model';
import type { ExtraOffering } from './extra-offerings';

/**
 * First-run onboarding state. Three steps: business, first offering, share.
 * Progress is kept in localStorage so a refresh resumes where the owner left
 * off. The workspace itself is created once, at the end of step 2; the ids of
 * what was created are stored so going back and forward never duplicates it.
 */

export type OnboardingPhase = 'welcome' | 'business' | 'offering' | 'share' | 'invite-confirm';

export interface BusinessForm {
  fullName: string;
  companyName: string;
  phone: string;
  countryIso: string;
  countryCode: string;
  timezone: string;
  industryKey: string;
  subTypeKey: string;
  customSubType: string;
}

export interface Provisioned {
  locationId?: string;
  serviceId: string;
}

export interface OnboardingSaved {
  phase: OnboardingPhase;
  business: BusinessForm;
  offering: OfferingBasics;
  extras: ExtraOffering[];
  provisioned: Provisioned | null;
  aiDismissed: boolean;
}

const KEY = 'onboarding_v3';
const LEGACY_KEYS = ['onboarding_step_v2', 'onboarding_form_v2'];

export const STEP_LABELS = ['Your business', 'First offering', 'Share'] as const;

export function phaseToStep(phase: OnboardingPhase): 1 | 2 | 3 | 0 {
  if (phase === 'business') return 1;
  if (phase === 'offering') return 2;
  if (phase === 'share') return 3;
  return 0;
}

function detectTimezone(): string {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
  } catch {
    return 'UTC';
  }
}

export function defaultBusiness(): BusinessForm {
  return {
    fullName: '',
    companyName: '',
    phone: '',
    countryIso: 'ZA',
    countryCode: '+27',
    timezone: detectTimezone(),
    industryKey: '',
    subTypeKey: '',
    customSubType: '',
  };
}

export function defaultSaved(): OnboardingSaved {
  return {
    phase: 'welcome',
    business: defaultBusiness(),
    offering: emptyBasics(),
    extras: [],
    provisioned: null,
    aiDismissed: false,
  };
}

export function loadSaved(): OnboardingSaved {
  const fallback = defaultSaved();
  if (typeof window === 'undefined') return fallback;
  try {
    const raw = window.localStorage.getItem(KEY);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw) as Partial<OnboardingSaved>;
    const phase = (['welcome', 'business', 'offering', 'share', 'invite-confirm'] as const).includes(
      parsed.phase as OnboardingPhase,
    )
      ? (parsed.phase as OnboardingPhase)
      : 'welcome';
    return {
      phase,
      business: { ...fallback.business, ...(parsed.business || {}) },
      offering: { ...fallback.offering, ...(parsed.offering || {}) },
      extras: Array.isArray(parsed.extras) ? parsed.extras : [],
      provisioned: parsed.provisioned?.serviceId ? parsed.provisioned : null,
      aiDismissed: Boolean(parsed.aiDismissed),
    };
  } catch {
    return fallback;
  }
}

export function persistSaved(state: OnboardingSaved) {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(KEY, JSON.stringify(state));
  } catch {
    /* storage unavailable: progress simply is not remembered */
  }
}

export function clearSaved() {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.removeItem(KEY);
    LEGACY_KEYS.forEach((k) => window.localStorage.removeItem(k));
  } catch {
    /* ignore */
  }
}

/** Workspace address segment derived from the business name. */
export function slugifySubdomain(name: string): string {
  return name
    ? name
        .toLowerCase()
        .replace(/[^a-z0-9-]/g, '-')
        .replace(/-+/g, '-')
        .replace(/^-|-$/g, '')
    : '';
}

const EUR = ['DE', 'FR', 'ES', 'IT', 'NL', 'BE', 'PT', 'AT', 'FI', 'GR', 'IE', 'LU', 'SK', 'SI', 'EE', 'LV', 'LT', 'MT', 'CY'];

/** Suggested price currency for a country. Undefined when we have no opinion. */
export function currencyForCountry(iso: string): string | undefined {
  if (iso === 'ZA') return 'ZAR';
  if (iso === 'GB') return 'GBP';
  if (iso === 'US') return 'USD';
  if (EUR.includes(iso)) return 'EUR';
  return undefined;
}
