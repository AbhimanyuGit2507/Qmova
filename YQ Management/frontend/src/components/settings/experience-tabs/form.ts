import { DEFAULT_PRIMARY, normalizeCustomerExperience } from '@yq/shared';
import { tvPrivacyModeFor, type TvPrivacyMode } from '@/lib/tv-privacy';
import type { SavedQuestion } from '@/lib/question-sets';

type Saved = ReturnType<typeof normalizeCustomerExperience>;

export interface ExperienceForm {
  experience: Omit<Saved, 'portal' | 'pwa' | 'geolocation' | 'otp' | 'feedback' | 'globalIntakeForm'> & {
    portal: NonNullable<Saved['portal']>;
    pwa: NonNullable<Saved['pwa']>;
    geolocation: NonNullable<Saved['geolocation']>;
    otp: NonNullable<Saved['otp']>;
    feedback: { questions: SavedQuestion[] };
    globalIntakeForm: SavedQuestion[];
    tvPrivacyMode: TvPrivacyMode;
  };
  branding: { enabled: boolean; logoUrl: string; primaryColor: string };
  askForRating: boolean;
  googleReviewUrl: string;
  longWaitMins: number;
}

export type SetForm = (patch: (form: ExperienceForm) => ExperienceForm) => void;

export interface TabProps {
  form: ExperienceForm;
  /** Changes one part of the saved page settings. */
  setExperience: (patch: Partial<ExperienceForm['experience']>) => void;
  setForm: (patch: Partial<ExperienceForm>) => void;
  tenant: AnyFixMe;
}

export const BRAND_COLOR = DEFAULT_PRIMARY;

const questions = (raw: unknown): SavedQuestion[] =>
  (Array.isArray(raw) ? raw : []).map((q: Partial<SavedQuestion>, i) => ({
    ...q,
    id: q.id || `q_${i}`,
    label: q.label ?? '',
    type: q.type || 'text',
  }));

export function formFromTenant(tenant: AnyFixMe, brandingAllowed: boolean): ExperienceForm {
  const saved = normalizeCustomerExperience(tenant?.customerExperience);
  return {
    experience: {
      ...saved,
      portal: saved.portal!,
      pwa: saved.pwa!,
      geolocation: saved.geolocation!,
      otp: saved.otp!,
      feedback: { questions: questions(saved.feedback?.questions) },
      globalIntakeForm: questions(saved.globalIntakeForm),
      tvPrivacyMode: tvPrivacyModeFor(tenant),
    },
    branding: {
      // Customers see a saved look until it is switched off, so show it as on.
      enabled: brandingAllowed && (tenant?.branding?.enabled ?? Boolean(tenant?.branding)),
      logoUrl: tenant?.branding?.logoUrl || '',
      primaryColor: tenant?.branding?.primaryColor || BRAND_COLOR,
    },
    askForRating: Boolean(tenant?.enableSmartReviews),
    googleReviewUrl: tenant?.emailSettings?.googleReviewUrl || '',
    longWaitMins: tenant?.reviewWaitThresholdMins || 15,
  };
}
