export type TvPrivacyMode = 'FULL_NAME' | 'MASKED_NAME' | 'TICKET_ONLY';

// Mirrors HEALTHCARE_TYPES in backend/src/common/privacy.util.ts.
const HEALTHCARE_TYPES = [
  'healthcare',
  'hospital',
  'general_practice',
  'dental_clinic',
  'specialist_clinic',
  'pharmacy',
];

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
  return HEALTHCARE_TYPES.includes(tenant?.businessType ?? '') ? 'MASKED_NAME' : 'FULL_NAME';
}
