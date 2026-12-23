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
