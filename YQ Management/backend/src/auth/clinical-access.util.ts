export const CLINICAL_ROLE_PATTERN =
  /\b(doctor|dr|nurse|(nurse |general )?practitioner|clinician|physician|(physio|psycho|occupational |speech )?therapist|dentist|orthodontist|(dental )?hygienist|pharmacist|lab (technician|technologist)|pathologist|phlebotomist|surgeon|midwife|optometrist|ophthalmologist|psychologist|psychiatrist|radiographer|radiologist)\b/i;

export interface ClinicalCaller {
  role?: string;
  isDeskToken?: boolean;
  allowedPages?: string[] | null;
  skills?: string[] | null;
  jobTitle?: string | null;
}

/**
 * Gates access to patient clinical notes, prescriptions, and medical profiles.
 * Owners/Admins always have access; Managers/Staff need an explicit
 * `clinical:read`/`clinical:write` grant or a clinical skill/title.
 */
export function hasClinicalAccess(
  user: ClinicalCaller | null | undefined,
  mode: 'read' | 'write' = 'read',
): boolean {
  if (!user?.role) return false;
  if (
    user.role === 'SUPER_ADMIN' ||
    user.role === 'OWNER' ||
    user.role === 'ADMIN'
  ) {
    return true;
  }
  const pages = Array.isArray(user.allowedPages) ? user.allowedPages : [];
  if (pages.includes('clinical:write')) return true;
  if (mode === 'read' && pages.includes('clinical:read')) return true;
  if (user.jobTitle && CLINICAL_ROLE_PATTERN.test(user.jobTitle)) return true;
  if (
    Array.isArray(user.skills) &&
    user.skills.some((s) => CLINICAL_ROLE_PATTERN.test(String(s)))
  ) {
    return true;
  }
  return false;
}

/** Whether a job title or skill alone opens patient records. */
export const isClinicalJob = (job: {
  title?: string | null;
  skills?: string[] | null;
}): boolean =>
  [job.title, ...(job.skills ?? [])].some((s) =>
    CLINICAL_ROLE_PATTERN.test(String(s ?? '')),
  );

export const holdsClinicalGrant = (pages?: string[] | null): boolean =>
  !!pages?.some((p) => p === 'clinical:read' || p === 'clinical:write');
