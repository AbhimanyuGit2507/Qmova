export type PatientRecordAccess = 'none' | 'view' | 'edit';

const READ = 'clinical:read';
const WRITE = 'clinical:write';

export const patientRecordAccess = (pages: string[]): PatientRecordAccess =>
  pages.includes(WRITE) ? 'edit' : pages.includes(READ) ? 'view' : 'none';

/** Swaps the patient-record grant and leaves every other entry alone. */
export function withPatientRecordAccess(pages: string[], access: PatientRecordAccess): string[] {
  const others = pages.filter((p) => p !== READ && p !== WRITE);
  if (access === 'none') return others;
  return [...others, READ, ...(access === 'edit' ? [WRITE] : [])];
}
