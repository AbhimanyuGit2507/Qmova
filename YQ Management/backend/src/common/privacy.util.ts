/**
 * Privacy Utilities for Healthcare & Enterprise Compliance (HIPAA / POPIA / GDPR)
 */
import { BUSINESS_CATALOG } from '../service-flow/business-catalog';

export type PrivacyMode = 'FULL_NAME' | 'MASKED_NAME' | 'TICKET_ONLY';

export function applyPrivacyMask(
  name?: string | null,
  mode: string = 'FULL_NAME',
): string {
  if (!name || !name.trim()) return 'Customer';
  if (mode === 'TICKET_ONLY') return 'Customer';

  if (mode === 'MASKED_NAME') {
    const parts = name.trim().split(/\s+/);
    return parts
      .map((part) => {
        if (part.length <= 1) return part;
        if (part.length === 2) return `${part[0]}*`;
        const maskLength = Math.max(part.length - 2, 2);
        return `${part[0]}${'*'.repeat(maskLength)}${part[part.length - 1]}`;
      })
      .join(' ');
  }

  return name;
}

/** For types typed by hand and older keys that the catalogue does not list. */
const HEALTHCARE_WORDS =
  /health|clinic|medical|hospital|dental|dentist|pharmac|optom|physio|doctor|general.?practi|(^|[^a-z])gp([^a-z]|$)|nursing|midwi|psycholog|psychiatr|radiolog|patholog/i;

const HEALTHCARE_TYPES = new Set([
  'healthcare',
  'hospital',
  ...(BUSINESS_CATALOG.find((i) => i.key === 'healthcare')?.subTypes.map(
    (s) => s.key,
  ) ?? []),
]);

/** Whether what this business writes down about a visitor is a patient record. */
export const isHealthcareBusiness = (businessType?: string | null): boolean =>
  HEALTHCARE_TYPES.has(businessType ?? '') ||
  HEALTHCARE_WORDS.test(businessType ?? '');

/**
 * The names the lobby TV may show. The owner's choice wins; a healthcare
 * workspace that never chose masks names.
 */
export function resolveTvPrivacyMode(
  tenant?: {
    customerExperience?: unknown;
    strictPrivacyMode?: boolean | null;
    businessType?: string | null;
  } | null,
): PrivacyMode {
  const chosen = (
    tenant?.customerExperience as { tvPrivacyMode?: string } | null | undefined
  )?.tvPrivacyMode;
  if (
    chosen === 'FULL_NAME' ||
    chosen === 'MASKED_NAME' ||
    chosen === 'TICKET_ONLY'
  ) {
    return chosen;
  }
  if (tenant?.strictPrivacyMode) return 'TICKET_ONLY';
  return isHealthcareBusiness(tenant?.businessType)
    ? 'MASKED_NAME'
    : 'FULL_NAME';
}
