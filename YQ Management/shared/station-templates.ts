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
    title: 'Vitals & Triage',
    subtitle: 'Capture patient baseline before doctor handoff',
    fields: [
      { key: 'bp', label: 'Blood Pressure', type: 'text', placeholder: '120/80', unit: 'mmHg', normalRange: '90–120 / 60–80' },
      { key: 'hr', label: 'Heart Rate', type: 'number', placeholder: '72', unit: 'bpm', normalRange: '60–100' },
      { key: 'spo2', label: 'SpO2', type: 'number', placeholder: '98', unit: '%', normalRange: '95–100' },
      { key: 'temp', label: 'Temperature', type: 'number', placeholder: '36.8', unit: '°C', normalRange: '36.1–37.2' },
      { key: 'weight', label: 'Weight', type: 'number', placeholder: '70', unit: 'kg' },
      { key: 'chiefComplaint', label: 'Chief Complaint / Triage Note', type: 'textarea', placeholder: 'Primary symptoms, onset, urgency flags...' },
      { key: 'urgent', label: 'Flag as Urgent for Doctor', type: 'boolean' },
    ],
  },
  soap: {
    key: 'soap',
    title: 'Consultation Note (SOAP)',
    subtitle: 'Structured summary alongside your EMR',
    fields: [
      { key: 'subjective', label: 'Subjective (Symptoms)', type: 'textarea', placeholder: 'Patient reported symptoms & history...' },
      { key: 'objective', label: 'Objective (Exam)', type: 'textarea', placeholder: 'Physical findings & vitals review...' },
      { key: 'assessment', label: 'Assessment', type: 'textarea', placeholder: 'Working diagnosis or impression...' },
      { key: 'plan', label: 'Plan & Follow-Up', type: 'textarea', placeholder: 'Medications, labs, next visit...' },
    ],
  },
  rx: {
    key: 'rx',
    title: 'Prescription (Rx)',
    subtitle: 'Digital medication instructions',
    fields: [
      { key: 'notes', label: 'Pharmacy / Dosage Notes', type: 'textarea', placeholder: 'Take with food, follow-up instructions...' },
    ],
    repeatableRowsLabel: 'Medications',
    repeatableRowPlaceholder: 'e.g. Amoxicillin 500mg — 1 tab 3x daily x 5 days',
  },
  formula: {
    key: 'formula',
    title: 'Color Formula & Client Card',
    subtitle: 'Consistent formulas & preferences every visit',
    fields: [
      { key: 'patchTestCleared', label: 'Patch Test / Allergy Check Clear', type: 'boolean' },
      { key: 'developer', label: 'Developer / Volume', type: 'text', placeholder: 'e.g. 20 Vol (6%) — 1:1.5 ratio' },
      { key: 'processingMinutes', label: 'Processing Time', type: 'number', placeholder: '35', unit: 'min' },
      { key: 'preferences', label: 'Style & Product Notes', type: 'textarea', placeholder: 'Hair texture, preferred finish, retail picks...' },
    ],
    repeatableRowsLabel: 'Formula Mix',
    repeatableRowPlaceholder: 'e.g. 30g 7N + 15g 7G',
  },
  inspection: {
    key: 'inspection',
    title: 'Digital Inspection / Job Sheet',
    subtitle: 'Color-coded checks with proof photos',
    fields: [
      { key: 'assetRef', label: 'Vehicle / Device / Serial', type: 'text', placeholder: 'e.g. Plate ABC-123 / IMEI' },
      { key: 'brakes_or_battery', label: 'Brakes / Battery', type: 'tri_state' },
      { key: 'tires_or_screen', label: 'Tires / Display', type: 'tri_state' },
      { key: 'fluids_or_ports', label: 'Fluids / Charging Port', type: 'tri_state' },
      { key: 'safety_check', label: 'Safety / Diagnostics', type: 'tri_state' },
      { key: 'statusChip', label: 'Job Status', type: 'select', options: ['Diagnosing', 'Awaiting Parts', 'Awaiting Approval', 'In Progress', 'QA Passed', 'Ready for Pickup'] },
      { key: 'techNotes', label: 'Technician Findings & Quote Notes', type: 'textarea', placeholder: 'Describe defects, recommended repairs, parts needed...' },
    ],
    repeatableRowsLabel: 'Recommended Parts / Tasks',
    repeatableRowPlaceholder: 'e.g. Front brake pads replacement',
  },
  kyc: {
    key: 'kyc',
    title: 'Compliance & Warm Handoff',
    subtitle: 'ID checks, transaction outcome & advisor notes',
    fields: [
      { key: 'idVerified', label: 'Photo ID Verified', type: 'boolean' },
      { key: 'docsComplete', label: 'Required Documents Complete', type: 'boolean' },
      { key: 'outcome', label: 'Outcome Code', type: 'select', options: ['Completed', 'Escalated to Advisor', 'Missing Documents', 'Callback Required', 'Referred'] },
      { key: 'handoffSummary', label: 'Warm Transfer Note', type: 'textarea', placeholder: 'Context for the next teller/advisor so client never repeats themselves...' },
    ],
  },
  order_note: {
    key: 'order_note',
    title: 'Table / Order Notes',
    subtitle: 'Allergies, pacing & kitchen pass coordination',
    fields: [
      { key: 'tableRef', label: 'Table / Zone', type: 'text', placeholder: 'e.g. Table 12 / Patio' },
      { key: 'allergyFlag', label: 'Allergy / Dietary Alert', type: 'text', placeholder: 'e.g. Severe peanut allergy, GF' },
      { key: 'courseStatus', label: 'Course Status', type: 'select', options: ['Seated', 'Order Placed', 'Starters Out', 'Mains Firing', 'Ready at Pass', 'Check Requested'] },
      { key: 'notes', label: 'Special Requests', type: 'textarea', placeholder: 'Birthday dessert, split check, substitutions...' },
    ],
  },
  pickup_check: {
    key: 'pickup_check',
    title: 'Verification & Handoff Check',
    subtitle: 'Fast scan, ID/bin check & redemption log',
    fields: [
      { key: 'binOrGate', label: 'Bin / Locker / Gate', type: 'text', placeholder: 'e.g. Bin B-4 or North Gate' },
      { key: 'idChecked', label: 'ID / Pass Verified', type: 'boolean' },
      { key: 'entitlement', label: 'Entitlement / Package', type: 'select', options: ['Entry Check-In', 'Order Pickup', 'Meal Voucher', 'Drink Token', 'Swag Kit', 'VIP Escort'] },
      { key: 'notes', label: 'Handoff Notes', type: 'textarea', placeholder: 'Curbside vehicle, missing item note...' },
    ],
  },
  general_note: {
    key: 'general_note',
    title: 'Service Notes',
    subtitle: 'Structured notes attached to this visit',
    fields: [
      { key: 'summary', label: 'Summary', type: 'textarea', placeholder: 'Key details, next steps, or handoff context...' },
      { key: 'followUpNeeded', label: 'Follow-up Required', type: 'boolean' },
    ],
  },
};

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

