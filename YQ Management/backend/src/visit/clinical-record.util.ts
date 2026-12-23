import { ConflictException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { decryptFields } from '../crypto/field-crypto';

export interface Actor {
  userId?: string;
  staffId?: string;
}

interface Versioned {
  /** updatedAt of the copy the person was editing; a mismatch is a conflict. */
  expectedUpdatedAt?: string | null;
}

export interface ClinicalNoteInput extends Versioned {
  symptoms?: string;
  vitals?: unknown;
  diagnosis?: string;
  plan?: string;
}

export interface PrescriptionInput extends Versioned {
  medications?: unknown;
  notes?: string;
}

export interface VisitRecordInput extends Versioned {
  data?: Record<string, unknown>;
  rows?: string[];
  isDraft?: boolean;
}

export interface MedicalProfile {
  allergies: string[];
  conditions: string[];
  medicines: string[];
  notes: string;
}

export type MedicalProfileInput = Partial<MedicalProfile> & Versioned;

export const EMPTY_PROFILE: MedicalProfile = {
  allergies: [],
  conditions: [],
  medicines: [],
  notes: '',
};

const CLINICAL_TEMPLATES = ['vitals', 'soap', 'rx'];
const HEALTHCARE =
  /health|clinic|medical|hospital|dental|dentist|pharmac|optom/i;

export const isHealthcareBusiness = (businessType?: string | null) =>
  HEALTHCARE.test(businessType ?? '');

/** In a healthcare business even a "general note" is about a patient. */
export const isClinicalTemplate = (key: string, healthcare: boolean) =>
  healthcare || CLINICAL_TEMPLATES.includes(key);

/** Serialises writers of one record, including the very first save. */
export async function lockRecord(tx: Prisma.TransactionClient, key: string) {
  await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${key}))`;
}

/**
 * Refuses to overwrite a change the person has not seen. `null` means "I saw
 * no record", so it conflicts with any existing one. Leaving it out keeps the
 * old behaviour for callers that do not send it; history covers those.
 */
export function assertUnchanged(
  actual: Date,
  expected: string | null | undefined,
  current: unknown,
) {
  if (expected === undefined) return;
  if (expected && new Date(expected).getTime() === actual.getTime()) return;
  throw new ConflictException({
    code: 'RECORD_CHANGED',
    message: 'Someone else changed this record while you were editing.',
    current,
  });
}

const list = (value: unknown): string[] =>
  Array.isArray(value)
    ? value
        .map((v) => String(v).trim().slice(0, 200))
        .filter(Boolean)
        .slice(0, 100)
    : [];

/** Merges the sent fields over what is stored; fields not sent stay as is. */
export function cleanProfile(
  input: MedicalProfileInput,
  current: MedicalProfile,
): MedicalProfile {
  return {
    allergies: input.allergies ? list(input.allergies) : current.allergies,
    conditions: input.conditions ? list(input.conditions) : current.conditions,
    medicines: input.medicines ? list(input.medicines) : current.medicines,
    notes:
      input.notes === undefined
        ? current.notes
        : String(input.notes).slice(0, 5000),
  };
}

/** Reads the encrypted document, falling back to the older plain columns. */
export function readProfile(row: {
  details: unknown;
  knownAllergies: string[];
  chronicConditions: string[];
}): MedicalProfile {
  const { details } = decryptFields('PatientMedicalProfile', row);
  const stored = (details ?? {}) as Partial<MedicalProfile>;
  return {
    ...EMPTY_PROFILE,
    ...stored,
    allergies: [...new Set([...row.knownAllergies, ...list(stored.allergies)])],
    conditions: [
      ...new Set([...row.chronicConditions, ...list(stored.conditions)]),
    ],
  };
}

/** Joins two patients' profiles. Nothing is dropped: a lost allergy is a risk. */
export function mergeProfiles(
  into: MedicalProfile,
  from: MedicalProfile,
): MedicalProfile {
  const union = (a: string[], b: string[]) => [...new Set([...a, ...b])];
  return {
    allergies: union(into.allergies, from.allergies),
    conditions: union(into.conditions, from.conditions),
    medicines: union(into.medicines, from.medicines),
    notes: [...new Set([into.notes, from.notes])].filter(Boolean).join('\n\n'),
  };
}
