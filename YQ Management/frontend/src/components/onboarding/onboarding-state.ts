import { mapCountryToRegionalCurrency, resolveCanonicalIndustry, suggestedWeek, type Week } from '@yq/shared';
import { emptyBasics, type OfferingBasics } from '@/components/offering/offering-model';
import type { ExtraOffering } from './extra-offerings';

/**
 * First-run onboarding state (v4 — 5 focused steps):
 * 1. Your business (owner name, business name, industry, exact sub-type, branch count)
 * 2. First branch (branch name, address, timezone, check-in style, optional extra branches)
 * 3. First service (name, duration, price, walk-in/online, optional extras)
 * 4. Plan fit (live check-plan-fit comparison; creates workspace on 14-day trial)
 * 5. Invite team & go live (booking link, QR, email/link team invites, AI stages, launch kit)
 */

export type OnboardingPhase =
  | 'welcome'
  | 'business'
  | 'location'
  | 'offering'
  | 'plan'
  | 'share'
  | 'invite-confirm';

export type CheckInStyle = 'both' | 'online' | 'walkin';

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
  branchCount: number;
}

export interface LocationForm {
  name: string;
  address: string;
  timezone: string;
  checkInStyle: CheckInStyle;
  /** Null until changed: then what is usual for this kind of business. */
  hours: Week | null;
  extraBranches: string[];
}

export interface Provisioned {
  locationId?: string;
  serviceId: string;
}

export interface OnboardingSaved {
  phase: OnboardingPhase;
  business: BusinessForm;
  location: LocationForm;
  offering: OfferingBasics;
  extras: ExtraOffering[];
  selectedPlanKey: string | null;
  provisioned: Provisioned | null;
  aiDismissed: boolean;
}

const KEY = 'onboarding_v4';
const LEGACY_KEYS = ['onboarding_v3', 'onboarding_step_v2', 'onboarding_form_v2'];

export const STEP_LABELS = ['Business', 'Location', 'Service', 'Plan', 'Launch'] as const;

export function phaseToStep(phase: OnboardingPhase): 1 | 2 | 3 | 4 | 5 | 0 {
  if (phase === 'business') return 1;
  if (phase === 'location') return 2;
  if (phase === 'offering') return 3;
  if (phase === 'plan') return 4;
  if (phase === 'share') return 5;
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
    branchCount: 1,
  };
}

export function defaultLocation(timezone = detectTimezone()): LocationForm {
  return {
    name: '',
    address: '',
    timezone,
    checkInStyle: 'both',
    hours: null,
    extraBranches: [],
  };
}

export const hoursFor = (location: LocationForm, business: BusinessForm): Week =>
  location.hours ??
  suggestedWeek(resolveCanonicalIndustry(`${business.subTypeKey === 'other' ? '' : business.subTypeKey} ${business.customSubType}`.trim() || business.industryKey).id);

export function defaultSaved(): OnboardingSaved {
  const tz = detectTimezone();
  return {
    phase: 'welcome',
    business: { ...defaultBusiness(), timezone: tz },
    location: defaultLocation(tz),
    offering: emptyBasics(),
    extras: [],
    selectedPlanKey: null,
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
    const validPhases: OnboardingPhase[] = [
      'welcome',
      'business',
      'location',
      'offering',
      'plan',
      'share',
      'invite-confirm',
    ];
    const phase = validPhases.includes(parsed.phase as OnboardingPhase)
      ? (parsed.phase as OnboardingPhase)
      : 'welcome';
    return {
      phase,
      business: { ...fallback.business, ...(parsed.business || {}) },
      location: { ...fallback.location, ...(parsed.location || {}) },
      offering: { ...fallback.offering, ...(parsed.offering || {}) },
      extras: Array.isArray(parsed.extras) ? parsed.extras : [],
      selectedPlanKey: typeof parsed.selectedPlanKey === 'string' ? parsed.selectedPlanKey : null,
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
    /* storage unavailable */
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

export function slugifySubdomain(name: string): string {
  return name
    ? name
        .toLowerCase()
        .replace(/[^a-z0-9-]/g, '-')
        .replace(/-+/g, '-')
        .replace(/^-|-$/g, '')
    : '';
}

export function currencyForCountry(iso: string): string | undefined {
  if (!iso) return undefined;
  if (iso.trim().toUpperCase() === 'GB' || iso.trim().toUpperCase() === 'UK') return 'GBP';
  return mapCountryToRegionalCurrency(iso);
}
