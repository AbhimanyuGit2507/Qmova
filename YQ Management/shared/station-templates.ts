import {
  type CanonicalIndustryId,
  type RecordTemplateKey,
  type StationActionId,
  type StationMode,
} from './industries';

export interface StationFieldSpec {
  key: string;
  label: string;
  type: 'text' | 'textarea' | 'number' | 'select' | 'boolean' | 'tri_state';
  placeholder?: string;
  unit?: string;
  options?: string[];
  normalRange?: string;
  required?: boolean;
}

export interface RecordTemplateSpec {
  key: RecordTemplateKey;
  title: string;
  subtitle: string;
  fields: StationFieldSpec[];
  repeatableRowsLabel?: string;
  repeatableRowPlaceholder?: string;
}

export const RECORD_TEMPLATES: Record<RecordTemplateKey, RecordTemplateSpec> = {
  vitals: {
    key: 'vitals',
    title: 'Vital signs',
    subtitle: 'Before the patient sees the doctor',
    fields: [
      { key: 'bp', label: 'Blood Pressure', type: 'text', placeholder: '120/80', unit: 'mmHg', normalRange: '90–120 / 60–80' },
      { key: 'hr', label: 'Heart Rate', type: 'number', placeholder: '72', unit: 'bpm', normalRange: '60–100' },
      { key: 'spo2', label: 'SpO2', type: 'number', placeholder: '98', unit: '%', normalRange: '95–100' },
      { key: 'temp', label: 'Temperature', type: 'number', placeholder: '36.8', unit: '°C', normalRange: '36.1–37.2' },
      { key: 'weight', label: 'Weight', type: 'number', placeholder: '70', unit: 'kg' },
      { key: 'chiefComplaint', label: 'Reason for the visit', type: 'textarea', placeholder: 'Symptoms, and since when' },
      { key: 'urgent', label: 'Urgent: the doctor should see them soon', type: 'boolean' },
    ],
  },
  soap: {
    key: 'soap',
    title: 'Consultation note',
    subtitle: 'SOAP: what they said, what you saw, what you think, what is next',
    fields: [
      { key: 'subjective', label: 'Subjective (Symptoms)', type: 'textarea', placeholder: 'What the patient told you' },
      { key: 'objective', label: 'Objective (Exam)', type: 'textarea', placeholder: 'What you found on examination' },
      { key: 'assessment', label: 'Assessment', type: 'textarea', placeholder: 'Diagnosis, or what you suspect' },
      { key: 'plan', label: 'Plan', type: 'textarea', placeholder: 'Medicine, tests, next visit' },
    ],
  },
  rx: {
    key: 'rx',
    title: 'Prescription',
    subtitle: 'Medicine and how to take it',
    fields: [
      { key: 'notes', label: 'Notes for the pharmacy', type: 'textarea', placeholder: 'e.g. Take with food' },
    ],
    repeatableRowsLabel: 'Medicine',
    repeatableRowPlaceholder: 'e.g. Amoxicillin 500mg — 1 tab 3x daily x 5 days',
  },
  formula: {
    key: 'formula',
    title: 'Colour card',
    subtitle: 'So the next visit gets the same result',
    fields: [
      { key: 'patchTestCleared', label: 'Patch test clear', type: 'boolean' },
      { key: 'developer', label: 'Developer', type: 'text', placeholder: 'e.g. 20 vol (6%), 1:1.5' },
      { key: 'processingMinutes', label: 'Developing time', type: 'number', placeholder: '35', unit: 'min' },
      { key: 'preferences', label: 'Style and products', type: 'textarea', placeholder: 'Hair type, finish they like, products they bought' },
    ],
    repeatableRowsLabel: 'Colour mix',
    repeatableRowPlaceholder: 'e.g. 30g 7N + 15g 7G',
  },
  inspection: {
    key: 'inspection',
    title: 'Job sheet',
    subtitle: 'What you checked and what it needs',
    fields: [
      { key: 'assetRef', label: 'Registration', type: 'text', placeholder: 'e.g. KZN 123 GP' },
      { key: 'brakes_or_battery', label: 'Brakes', type: 'tri_state' },
      { key: 'tires_or_screen', label: 'Tyres', type: 'tri_state' },
      { key: 'fluids_or_ports', label: 'Oil and fluids', type: 'tri_state' },
      { key: 'safety_check', label: 'Lights and safety', type: 'tri_state' },
      { key: 'statusChip', label: 'Where the job is', type: 'select', options: ['Checking', 'Waiting for parts', 'Waiting for the customer', 'Being worked on', 'Tested', 'Ready to collect'] },
      { key: 'techNotes', label: 'What you found', type: 'textarea', placeholder: 'Faults, and what you suggest' },
    ],
    repeatableRowsLabel: 'Parts and work needed',
    repeatableRowPlaceholder: 'e.g. Front brake pads',
  },
  kyc: {
    key: 'kyc',
    title: 'Client checks',
    subtitle: 'ID, documents and what happens next',
    fields: [
      { key: 'idVerified', label: 'Photo ID checked', type: 'boolean' },
      { key: 'docsComplete', label: 'All documents received', type: 'boolean' },
      { key: 'outcome', label: 'Result', type: 'select', options: ['Done', 'Passed to an adviser', 'Documents missing', 'Call them back', 'Referred'] },
      { key: 'handoffSummary', label: 'Note for the next person', type: 'textarea', placeholder: 'So the client does not have to explain it again' },
    ],
  },
  order_note: {
    key: 'order_note',
    title: 'Table notes',
    subtitle: 'Allergies, courses and requests',
    fields: [
      { key: 'tableRef', label: 'Table', type: 'text', placeholder: 'e.g. 12, or patio' },
      { key: 'allergyFlag', label: 'Allergies and diet', type: 'text', placeholder: 'e.g. Severe peanut allergy' },
      { key: 'courseStatus', label: 'Where the meal is', type: 'select', options: ['Seated', 'Order taken', 'Starters served', 'Mains being made', 'Mains served', 'Asked for the bill'] },
      { key: 'notes', label: 'Requests', type: 'textarea', placeholder: 'Birthday dessert, split bill, swaps' },
    ],
  },
  pickup_check: {
    key: 'pickup_check',
    title: 'Handover',
    subtitle: 'What was handed over, and to whom',
    fields: [
      { key: 'binOrGate', label: 'Shelf, locker or gate', type: 'text', placeholder: 'e.g. B4, or north gate' },
      { key: 'idChecked', label: 'ID or pass checked', type: 'boolean' },
      { key: 'entitlement', label: 'What they get', type: 'select', options: ['Entry', 'Order', 'Meal', 'Drink', 'Gift bag', 'VIP host'] },
      { key: 'notes', label: 'Notes', type: 'textarea', placeholder: 'e.g. One item missing' },
    ],
  },
  general_note: {
    key: 'general_note',
    title: 'Notes',
    subtitle: 'Kept with this visit',
    fields: [
      { key: 'summary', label: 'Summary', type: 'textarea', placeholder: 'What happened, and what is next' },
      { key: 'followUpNeeded', label: 'Needs a follow-up', type: 'boolean' },
    ],
  },
};

/**
 * True when a measurement falls outside the usual adult range, e.g. "148/95"
 * against "90–120 / 60–80". Anything that is not a number is left alone.
 */
export function outsideNormal(field: Pick<StationFieldSpec, 'normalRange'>, value: unknown): boolean {
  if (!field.normalRange || value === null || value === undefined || value === '') return false;
  const measured = String(value).split('/');
  return field.normalRange.split('/').some((range, i) => {
    const [low, high] = range.split('–').map(Number);
    const n = parseFloat((measured[i] ?? '').replace(',', '.'));
    return Number.isFinite(n) && (n < low || n > high);
  });
}

/** What a job sheet asks when the job is a phone or another device, not a vehicle. */
const DEVICE_LABELS: Record<string, Pick<StationFieldSpec, 'label' | 'placeholder'>> = {
  assetRef: { label: 'Device and serial number', placeholder: 'e.g. Galaxy A54, IMEI ending 4821' },
  brakes_or_battery: { label: 'Battery' },
  tires_or_screen: { label: 'Screen' },
  fluids_or_ports: { label: 'Charging port' },
  safety_check: { label: 'Buttons, sound and camera' },
};
const DEVICES = /phone|device|computer|laptop|tablet|electronic|appliance/i;

/** The form for a desk, in the words of the business that uses it. */
export function recordTemplate(key: string, businessType?: string | null): RecordTemplateSpec {
  const spec = RECORD_TEMPLATES[key as RecordTemplateKey] ?? RECORD_TEMPLATES.general_note;
  if (spec.key !== 'inspection' || !DEVICES.test(businessType ?? '')) return spec;
  return {
    ...spec,
    repeatableRowPlaceholder: 'e.g. New screen',
    fields: spec.fields.map((f) => ({ ...f, ...DEVICE_LABELS[f.key] })),
  };
}

export interface StationWidgetConfig {
  id: string;
  type: string;
  position?: { colSpan?: number; rowSpan?: number };
  config?: Record<string, unknown>;
}

export interface StationTemplateConfig {
  id: string;
  name: string;
  color?: string;
  description?: string;
  industry?: CanonicalIndustryId | string;
  role?: string;
  stationLabel?: string;
  mode?: StationMode;
  enabledActions?: StationActionId[];
  recordTemplateKeys?: RecordTemplateKey[];
  timerPresetsMinutes?: number[];
  quickNoteChips?: string[];
  layout?: StationWidgetConfig[];
}

export interface StationLayoutData {
  version: 2;
  assignments: Record<string, string>;
  templates: StationTemplateConfig[];
}

export function resolveStationWidgetColSpan(colSpan?: number): string {
  if (colSpan === 3) return 'lg:col-span-3';
  if (colSpan === 2) return 'lg:col-span-2';
  return 'col-span-1';
}

export function resolveStationWidgetRowSpan(rowSpan?: number): string {
  if (rowSpan === 3) return 'lg:row-span-3';
  if (rowSpan === 2) return 'lg:row-span-2';
  return 'row-span-1';
}

