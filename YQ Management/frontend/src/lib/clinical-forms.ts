import type { LoadedRecord } from './clinical-record';

export const EMPTY_VITALS = { bp: '', hr: '', temp: '', weight: '' };
export interface NoteForm {
  symptoms: string;
  diagnosis: string;
  plan: string;
  vitals: typeof EMPTY_VITALS;
}
export const EMPTY_NOTE: NoteForm = { symptoms: '', diagnosis: '', plan: '', vitals: EMPTY_VITALS };

type SavedNote = { updatedAt?: string; symptoms?: string | null; diagnosis?: string | null; plan?: string | null; vitals?: Partial<Record<keyof typeof EMPTY_VITALS, string | number | null>> | null };

const text = (v: unknown) => (v === null || v === undefined ? '' : String(v));

export function noteToForm(note: SavedNote | null): LoadedRecord<NoteForm> {
  return {
    updatedAt: note?.updatedAt ? new Date(note.updatedAt).toISOString() : null,
    form: {
      symptoms: text(note?.symptoms),
      diagnosis: text(note?.diagnosis),
      plan: text(note?.plan),
      vitals: {
        bp: text(note?.vitals?.bp),
        hr: text(note?.vitals?.hr),
        temp: text(note?.vitals?.temp),
        weight: text(note?.vitals?.weight),
      },
    },
  };
}

export const describeNote = (f: NoteForm) => [
  { label: 'Symptoms', text: f.symptoms },
  { label: 'Blood pressure', text: f.vitals.bp },
  { label: 'Heart rate', text: f.vitals.hr },
  { label: 'Temperature', text: f.vitals.temp },
  { label: 'Weight', text: f.vitals.weight },
  { label: 'Diagnosis', text: f.diagnosis },
  { label: 'Plan', text: f.plan },
];

export interface Medication {
  name: string;
  dosage: string;
  frequency: string;
  duration: string;
  instructions: string;
}
export interface RxForm {
  medications: Medication[];
  notes: string;
}
export const EMPTY_RX: RxForm = { medications: [], notes: '' };
export const EMPTY_MEDICATION: Medication = { name: '', dosage: '', frequency: '', duration: '', instructions: '' };

type SavedRx = { updatedAt?: string; medications?: Partial<Medication>[] | null; notes?: string | null };

export function rxToForm(rx: SavedRx | null): LoadedRecord<RxForm> {
  return {
    updatedAt: rx?.updatedAt ? new Date(rx.updatedAt).toISOString() : null,
    form: {
      medications: (Array.isArray(rx?.medications) ? rx.medications : []).map((m) => ({
        name: text(m?.name),
        dosage: text(m?.dosage),
        frequency: text(m?.frequency),
        duration: text(m?.duration),
        instructions: text(m?.instructions),
      })),
      notes: text(rx?.notes),
    },
  };
}

export const describeRx = (f: RxForm) => [
  {
    label: 'Medication',
    text: f.medications
      .map((m) => [m.name, m.dosage, m.frequency, m.duration, m.instructions].filter(Boolean).join(', '))
      .join('\n'),
  },
  { label: 'Pharmacy notes', text: f.notes },
];

/** Allergies, conditions and medicines are typed one per line. */
export interface ProfileForm {
  allergies: string;
  conditions: string;
  medicines: string;
  notes: string;
}
export const EMPTY_PROFILE: ProfileForm = { allergies: '', conditions: '', medicines: '', notes: '' };

export interface MedicalProfile {
  allergies?: string[] | null;
  conditions?: string[] | null;
  medicines?: string[] | null;
  notes?: string | null;
  updatedAt?: string | null;
}

const lines = (v: string) => [...new Set(v.split('\n').map((l) => l.trim()).filter(Boolean))];

export function profileToForm(p: MedicalProfile | null): LoadedRecord<ProfileForm> {
  return {
    updatedAt: p?.updatedAt ? new Date(p.updatedAt).toISOString() : null,
    form: {
      allergies: (p?.allergies ?? []).join('\n'),
      conditions: (p?.conditions ?? []).join('\n'),
      medicines: (p?.medicines ?? []).join('\n'),
      notes: text(p?.notes),
    },
  };
}

export const formToProfile = (f: ProfileForm) => ({
  allergies: lines(f.allergies),
  conditions: lines(f.conditions),
  medicines: lines(f.medicines),
  notes: f.notes.trim(),
});

export const describeProfile = (f: ProfileForm) => [
  { label: 'Allergies', text: f.allergies },
  { label: 'Conditions', text: f.conditions },
  { label: 'Medicines', text: f.medicines },
  { label: 'Notes', text: f.notes },
];

export interface EarlierVersion {
  id?: string;
  recordType: string;
  snapshot: Record<string, unknown> | null;
  authorUserId?: string | null;
  authorStaffId?: string | null;
  createdAt: string;
}

const RECORD_NAMES: Record<string, string> = {
  clinicalnote: 'Clinical note',
  note: 'Clinical note',
  prescription: 'Prescription',
  visitrecord: 'Visit record',
  record: 'Visit record',
  medicalprofile: 'Medical profile',
};
export const recordName = (type: string) => RECORD_NAMES[type.toLowerCase().replace(/[^a-z]/g, '')] ?? 'Record';

const readable = (v: unknown): string => {
  if (v === null || v === undefined || v === '') return '';
  if (Array.isArray(v)) return v.map(readable).filter(Boolean).join('\n');
  if (typeof v === 'object') {
    return Object.entries(v)
      .map(([k, x]) => [fieldName(k), readable(x)] as const)
      .filter(([, x]) => x)
      .map(([k, x]) => `${k}: ${x}`)
      .join(', ');
  }
  return typeof v === 'boolean' ? (v ? 'Yes' : 'No') : String(v);
};
const fieldName = (key: string) => {
  const words = key.replace(/([a-z])([A-Z])/g, '$1 $2').replace(/_/g, ' ').toLowerCase();
  return words.charAt(0).toUpperCase() + words.slice(1);
};
const NOT_CONTENT = /^(id|.*Id|createdAt|updatedAt|deletedAt|isDraft|templateKey)$/;

/** What an earlier version said, whatever kind of record it was. */
export function describeSnapshot(v: Pick<EarlierVersion, 'recordType' | 'snapshot'>): { label: string; text: string }[] {
  const s = v.snapshot ?? {};
  const name = recordName(v.recordType);
  const parts =
    name === 'Clinical note'
      ? describeNote(noteToForm(s as SavedNote).form)
      : name === 'Prescription'
        ? describeRx(rxToForm(s as SavedRx).form)
        : Object.entries(s)
            .filter(([k]) => !NOT_CONTENT.test(k))
            .map(([k, x]) => ({ label: fieldName(k), text: readable(x) }));
  return parts.filter((p) => p.text);
}

export interface AccessEntry {
  id?: string;
  action: string;
  resource: string;
  userId?: string | null;
  staffId?: string | null;
  createdAt: string;
}

const ACTION_WORDS: [RegExp, string][] = [
  [/delete|remove/i, 'deleted'],
  [/send|share/i, 'sent'],
  [/create|update|write|edit|put|patch|save/i, 'changed'],
  [/view|read|get|list|open/i, 'viewed'],
];

/** "viewed the clinical note" */
export function accessLine(e: Pick<AccessEntry, 'action' | 'resource'>): string {
  const verb = ACTION_WORDS.find(([re]) => re.test(e.action))?.[1] ?? 'used';
  const plain = recordName(e.resource);
  const what = plain === 'Record' ? e.resource.replace(/[_-]/g, ' ').replace(/([a-z])([A-Z])/g, '$1 $2') : plain;
  return `${verb} the ${what.toLowerCase()}`;
}
