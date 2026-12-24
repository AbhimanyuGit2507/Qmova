export type TvPrivacyMode = 'FULL_NAME' | 'MASKED_NAME' | 'TICKET_ONLY';

// Mirrors backend/src/common/privacy.util.ts (a test there compares the two).
const HEALTHCARE_TYPES = [
  'healthcare',
  'hospital',
  'general_practice',
  'dental_clinic',
  'specialist_clinic',
  'pharmacy',
];
const HEALTHCARE_WORDS =
  /health|clinic|medical|hospital|dental|dentist|pharmac|optom|physio|doctor|general.?practi|(^|[^a-z])gp([^a-z]|$)|nursing|midwi|psycholog|psychiatr|radiolog|patholog/i;

/** The saved choice, else the default the lobby TV applies to this tenant. */
export function tvPrivacyModeFor(
  tenant?: {
    customerExperience?: unknown;
    strictPrivacyMode?: boolean | null;
    businessType?: string | null;
  } | null,
): TvPrivacyMode {
  const chosen = (tenant?.customerExperience as { tvPrivacyMode?: string } | null | undefined)?.tvPrivacyMode;
  if (chosen === 'FULL_NAME' || chosen === 'MASKED_NAME' || chosen === 'TICKET_ONLY') return chosen;
  if (tenant?.strictPrivacyMode) return 'TICKET_ONLY';
  const type = tenant?.businessType ?? '';
  return HEALTHCARE_TYPES.includes(type) || HEALTHCARE_WORDS.test(type) ? 'MASKED_NAME' : 'FULL_NAME';
}
