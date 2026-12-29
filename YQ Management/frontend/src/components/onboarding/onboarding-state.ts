import { mapCountryToRegionalCurrency, readSetupPlan, resolveCanonicalIndustry, suggestedWeek, type SetupFinder, type SetupPlan, type Week } from '@yq/shared';

/**
 * First-run set-up, five steps:
 * 1. The business: who, what it is called, phone, time zone
 * 2. Services: described to Copilot or picked ready-made, then checked and changed
 * 3. The place: name, address, opening hours, how many places there are
 * 4. The plan: 14-day trial; the workspace is created here
 * 5. Launch: booking link, table finder, team, first screens
 */
export type OnboardingPhase = 'welcome' | 'business' | 'setup' | 'location' | 'plan' | 'share' | 'invite-confirm';

export interface BusinessForm {
  fullName: string;
  companyName: string;
  phone: string;
  countryIso: string;
  countryCode: string;
  timezone: string;
  /** Industry of the page they signed up from. */
  industryKey: string;
  branchCount: number;
}

export interface LocationForm {
  name: string;
  address: string;
  timezone: string;
  /** Null until changed: then what they told Copilot, or what is usual. */
  hours: Week | null;
}

export interface Provisioned {
  locationId?: string | null;
  serviceId: string;
  /** The guest list made for an event. */
  seating?: { id: string; code: string; kind: SetupFinder['kind'] } | null;
  /** Parts that could not be made. */
  missing?: string[];
}

/** The set-up they are looking at and the talk with Copilot around it. */
export interface SetupDraft {
  /** What they wrote in the box at the start. */
  words: string;
  /** Everything asked so far, oldest first. */
  said: string[];
  plan: SetupPlan | null;
  reply: string;
  question: string;
  ideas: string[];
  changes: string[];
  /** The plan before Copilot's last change. */
  before: SetupPlan | null;
}

export interface OnboardingSaved {
  phase: OnboardingPhase;
  business: BusinessForm;
  location: LocationForm;
  setup: SetupDraft;
  selectedPlanKey: string | null;
  provisioned: Provisioned | null;
}

const KEY = 'onboarding_v5';
const LEGACY_KEYS = ['onboarding_v4', 'onboarding_v3', 'onboarding_step_v2', 'onboarding_form_v2'];

export const STEP_LABELS = ['Business', 'Services', 'Place', 'Plan', 'Launch'] as const;

export function phaseToStep(phase: OnboardingPhase): 1 | 2 | 3 | 4 | 5 | 0 {
  if (phase === 'business') return 1;
  if (phase === 'setup') return 2;
  if (phase === 'location') return 3;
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
    branchCount: 1,
  };
}

export function defaultLocation(timezone = detectTimezone()): LocationForm {
  return {
    name: '',
    address: '',
    timezone,
    hours: null,
  };
}

export const hoursFor = (location: LocationForm, setup: SetupDraft, business: BusinessForm): Week =>
  location.hours ??
  setup.plan?.hours ??
  suggestedWeek(resolveCanonicalIndustry(setup.plan?.businessType || business.industryKey).id);

export const emptySetup = (): SetupDraft => ({
  words: '',
  said: [],
  plan: null,
  reply: '',
  question: '',
  ideas: [],
  changes: [],
  before: null,
});

export function defaultSaved(): OnboardingSaved {
  const tz = detectTimezone();
  return {
    phase: 'welcome',
    business: { ...defaultBusiness(), timezone: tz },
    location: defaultLocation(tz),
    setup: emptySetup(),
    selectedPlanKey: null,
    provisioned: null,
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
      'setup',
      'location',
      'plan',
      'share',
      'invite-confirm',
    ];
    const provisioned = parsed.provisioned?.serviceId ? parsed.provisioned : null;
    const setup = { ...fallback.setup, ...(parsed.setup || {}) };
    setup.plan = setup.plan && readSetupPlan(setup.plan) ? setup.plan : null;
    const known = validPhases.includes(parsed.phase as OnboardingPhase) ? (parsed.phase as OnboardingPhase) : 'welcome';
    // The place and the plan come after the services.
    const phase = !setup.plan && !provisioned && (known === 'location' || known === 'plan') ? 'setup' : known;
    return {
      phase,
      business: { ...fallback.business, ...(parsed.business || {}) },
      location: { ...fallback.location, ...(parsed.location || {}) },
      setup,
      selectedPlanKey: typeof parsed.selectedPlanKey === 'string' ? parsed.selectedPlanKey : null,
      provisioned,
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
