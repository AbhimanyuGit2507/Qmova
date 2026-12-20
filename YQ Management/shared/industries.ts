/**
 * Canonical industry vertical & on-ground role registry shared across
 * Settings (Station Builder), Station (My Desk), Service Desk, Onboarding,
 * and AI Copilot — replacing disconnected vertical lists.
 */

export type CanonicalIndustryId =
  | 'healthcare'
  | 'restaurant'
  | 'salon'
  | 'banking'
  | 'repair'
  | 'events'
  | 'retail'
  | 'general';

export type StationMode = 'focus' | 'split' | 'kds';

export type StationActionId =
  | 'call_next'
  | 'start'
  | 'complete'
  | 'hold'
  | 'skip'
  | 'no_show'
  | 'transfer'
  | 'scan_qr'
  | 'walk_in'
  | 'payment'
  | 'upsell'
  | 'whatsapp'
  | 'attach_photo'
  | 'voice_note'
  | 'ai_brief';

export type RecordTemplateKey =
  | 'vitals'
  | 'soap'
  | 'rx'
  | 'formula'
  | 'inspection'
  | 'kyc'
  | 'order_note'
  | 'pickup_check'
  | 'general_note';

export interface RoleStationPreset {
  id: string;
  label: string;
  stationLabel: string;
  mode: StationMode;
  actions: StationActionId[];
  recordTemplates: RecordTemplateKey[];
  timerPresetsMinutes: number[];
  quickNoteChips: string[];
  widgets: Array<{
    id: string;
    type: string;
    position: { colSpan: number; rowSpan: number };
    config?: Record<string, unknown>;
  }>;
}

export interface CanonicalIndustrySpec {
  id: CanonicalIndustryId;
  label: string;
  defaultStationLabel: string;
  visitorLabel: string;
  visitorLabelPlural: string;
  ticketLabel: string;
  providerLabel: string;
  safetyBannerLabel?: string;
  roles: RoleStationPreset[];
}

export const CANONICAL_INDUSTRIES: readonly CanonicalIndustrySpec[] = [
  {
    id: 'healthcare',
    label: 'Clinics & Healthcare',
    defaultStationLabel: 'Consult Desk',
    visitorLabel: 'Patient',
    visitorLabelPlural: 'Patients',
    ticketLabel: 'Token',
    providerLabel: 'Clinician',
    safetyBannerLabel: 'Allergies & Clinical Alerts',
    roles: [
      {
        id: 'doctor',
        label: 'Doctor / Physician',
        stationLabel: 'Consult Desk',
        mode: 'split',
        actions: ['call_next', 'start', 'complete', 'hold', 'transfer', 'no_show', 'payment', 'whatsapp', 'attach_photo', 'voice_note', 'ai_brief'],
        recordTemplates: ['soap', 'vitals', 'rx'],
        timerPresetsMinutes: [10, 15, 20, 30],
        quickNoteChips: ['Follow-up in 1 week', 'Labs ordered', 'Cleared to discharge', 'Referred to specialist'],
        widgets: [
          { id: 'current-1', type: 'CurrentTicketWidget', position: { colSpan: 1, rowSpan: 2 } },
          { id: 'pipeline-1', type: 'VisitPipelineWidget', position: { colSpan: 2, rowSpan: 1 } },
          { id: 'clinical-1', type: 'ClinicalNotesWidget', position: { colSpan: 1, rowSpan: 2 } },
          { id: 'rx-1', type: 'PrescriptionWidget', position: { colSpan: 1, rowSpan: 2 } },
          { id: 'history-1', type: 'CustomerHistoryWidget', position: { colSpan: 1, rowSpan: 1 } },
          { id: 'queue-1', type: 'QueueGridWidget', position: { colSpan: 2, rowSpan: 1 } },
        ],
      },
      {
        id: 'nurse',
        label: 'Nurse / Triage',
        stationLabel: 'Triage Station',
        mode: 'kds',
        actions: ['call_next', 'start', 'complete', 'transfer', 'hold', 'scan_qr', 'voice_note', 'attach_photo', 'ai_brief'],
        recordTemplates: ['vitals', 'general_note'],
        timerPresetsMinutes: [5, 10, 15],
        quickNoteChips: ['Vitals normal', 'Urgent — prioritize doctor', 'Fever flagged', 'Ready for consult'],
        widgets: [
          { id: 'current-1', type: 'CurrentTicketWidget', position: { colSpan: 1, rowSpan: 2 } },
          { id: 'pipeline-1', type: 'VisitPipelineWidget', position: { colSpan: 2, rowSpan: 1 } },
          { id: 'record-1', type: 'StructuredRecordWidget', position: { colSpan: 1, rowSpan: 1 }, config: { templateKey: 'vitals' } },
          { id: 'history-1', type: 'CustomerHistoryWidget', position: { colSpan: 1, rowSpan: 1 } },
          { id: 'queue-1', type: 'QueueGridWidget', position: { colSpan: 2, rowSpan: 1 } },
          { id: 'comms-1', type: 'TeamCommsWidget', position: { colSpan: 1, rowSpan: 1 } },
        ],
      },
      {
        id: 'pharmacy_lab',
        label: 'Lab / Pharmacy',
        stationLabel: 'Dispensary',
        mode: 'focus',
        actions: ['scan_qr', 'call_next', 'start', 'complete', 'payment', 'whatsapp', 'attach_photo'],
        recordTemplates: ['general_note'],
        timerPresetsMinutes: [5, 15, 30],
        quickNoteChips: ['Sample collected', 'Meds dispensed', 'Counselled dosage', 'Report pending'],
        widgets: [
          { id: 'current-1', type: 'CurrentTicketWidget', position: { colSpan: 1, rowSpan: 2 } },
          { id: 'pipeline-1', type: 'VisitPipelineWidget', position: { colSpan: 2, rowSpan: 1 } },
          { id: 'queue-1', type: 'QueueGridWidget', position: { colSpan: 2, rowSpan: 1 } },
        ],
      },
    ],
  },
  {
    id: 'restaurant',
    label: 'Restaurants & Cafes',
    defaultStationLabel: 'Floor Station',
    visitorLabel: 'Guest',
    visitorLabelPlural: 'Guests',
    ticketLabel: 'Table / Ticket',
    providerLabel: 'Server',
    safetyBannerLabel: 'Allergies & Dietary Notes',
    roles: [
      {
        id: 'waiter',
        label: 'Waiter / Server',
        stationLabel: 'Floor Station',
        mode: 'focus',
        actions: ['call_next', 'start', 'complete', 'hold', 'upsell', 'payment', 'whatsapp', 'transfer'],
        recordTemplates: ['order_note'],
        timerPresetsMinutes: [10, 15, 25, 40],
        quickNoteChips: ['Water & menu dropped', 'Mains fired', 'Check requested', 'Allergy confirmed with kitchen'],
        widgets: [
          { id: 'current-1', type: 'CurrentTicketWidget', position: { colSpan: 1, rowSpan: 2 } },
          { id: 'pipeline-1', type: 'VisitPipelineWidget', position: { colSpan: 2, rowSpan: 1 } },
          { id: 'record-1', type: 'StructuredRecordWidget', position: { colSpan: 1, rowSpan: 1 }, config: { templateKey: 'order_note' } },
          { id: 'queue-1', type: 'QueueGridWidget', position: { colSpan: 2, rowSpan: 1 } },
        ],
      },
      {
        id: 'kitchen',
        label: 'Kitchen / Expo',
        stationLabel: 'Kitchen Pass',
        mode: 'kds',
        actions: ['start', 'complete', 'hold', 'transfer'],
        recordTemplates: ['order_note'],
        timerPresetsMinutes: [5, 10, 15, 20],
        quickNoteChips: ['Firing now', 'Ready at pass', 'Needs runner', '86 item substitution'],
        widgets: [
          { id: 'queue-1', type: 'QueueGridWidget', position: { colSpan: 2, rowSpan: 2 } },
          { id: 'pipeline-1', type: 'VisitPipelineWidget', position: { colSpan: 1, rowSpan: 1 } },
          { id: 'comms-1', type: 'TeamCommsWidget', position: { colSpan: 1, rowSpan: 1 } },
        ],
      },
    ],
  },
  {
    id: 'salon',
    label: 'Salons, Barbers & Spas',
    defaultStationLabel: 'Stylist Chair',
    visitorLabel: 'Client',
    visitorLabelPlural: 'Clients',
    ticketLabel: 'Booking',
    providerLabel: 'Stylist',
    safetyBannerLabel: 'Allergies & Patch Test',
    roles: [
      {
        id: 'stylist',
        label: 'Stylist / Colorist / Therapist',
        stationLabel: 'Stylist Chair',
        mode: 'focus',
        actions: ['call_next', 'start', 'complete', 'hold', 'upsell', 'payment', 'attach_photo', 'voice_note', 'whatsapp'],
        recordTemplates: ['formula', 'general_note'],
        timerPresetsMinutes: [15, 25, 35, 45],
        quickNoteChips: ['Processing started', 'Patch test clear', 'Retail recommended', 'Rebook in 6 weeks'],
        widgets: [
          { id: 'current-1', type: 'CurrentTicketWidget', position: { colSpan: 1, rowSpan: 2 } },
          { id: 'record-1', type: 'StructuredRecordWidget', position: { colSpan: 1, rowSpan: 2 }, config: { templateKey: 'formula' } },
          { id: 'history-1', type: 'CustomerHistoryWidget', position: { colSpan: 1, rowSpan: 1 } },
          { id: 'schedule-1', type: 'ScheduleWidget', position: { colSpan: 1, rowSpan: 1 } },
          { id: 'pipeline-1', type: 'VisitPipelineWidget', position: { colSpan: 2, rowSpan: 1 } },
        ],
      },
    ],
  },
  {
    id: 'banking',
    label: 'Banks & Service Counters',
    defaultStationLabel: 'Teller Window',
    visitorLabel: 'Client',
    visitorLabelPlural: 'Clients',
    ticketLabel: 'Ticket',
    providerLabel: 'Teller',
    safetyBannerLabel: 'VIP / Compliance Alert',
    roles: [
      {
        id: 'teller',
        label: 'Teller / Advisor',
        stationLabel: 'Teller Window',
        mode: 'split',
        actions: ['call_next', 'start', 'complete', 'hold', 'skip', 'no_show', 'transfer', 'whatsapp', 'attach_photo', 'ai_brief'],
        recordTemplates: ['kyc', 'general_note'],
        timerPresetsMinutes: [5, 10, 20],
        quickNoteChips: ['ID verified', 'Escalated to advisor', 'Docs missing — rescheduled', 'Signed & archived'],
        widgets: [
          { id: 'current-1', type: 'CurrentTicketWidget', position: { colSpan: 1, rowSpan: 2 } },
          { id: 'pipeline-1', type: 'VisitPipelineWidget', position: { colSpan: 2, rowSpan: 1 } },
          { id: 'record-1', type: 'StructuredRecordWidget', position: { colSpan: 1, rowSpan: 1 }, config: { templateKey: 'kyc' } },
          { id: 'history-1', type: 'CustomerHistoryWidget', position: { colSpan: 1, rowSpan: 1 } },
          { id: 'queue-1', type: 'QueueGridWidget', position: { colSpan: 2, rowSpan: 1 } },
        ],
      },
    ],
  },
  {
    id: 'repair',
    label: 'Auto Service & Tech Repair',
    defaultStationLabel: 'Service Bay',
    visitorLabel: 'Customer',
    visitorLabelPlural: 'Customers',
    ticketLabel: 'Job Card',
    providerLabel: 'Technician',
    roles: [
      {
        id: 'mechanic',
        label: 'Mechanic / Technician',
        stationLabel: 'Service Bay',
        mode: 'focus',
        actions: ['start', 'complete', 'hold', 'transfer', 'attach_photo', 'voice_note', 'upsell', 'whatsapp'],
        recordTemplates: ['inspection', 'general_note'],
        timerPresetsMinutes: [20, 45, 60, 90],
        quickNoteChips: ['Awaiting parts', 'Awaiting customer approval', 'QA passed', 'Ready for pickup'],
        widgets: [
          { id: 'current-1', type: 'CurrentTicketWidget', position: { colSpan: 1, rowSpan: 2 } },
          { id: 'record-1', type: 'StructuredRecordWidget', position: { colSpan: 2, rowSpan: 2 }, config: { templateKey: 'inspection' } },
          { id: 'pipeline-1', type: 'VisitPipelineWidget', position: { colSpan: 2, rowSpan: 1 } },
          { id: 'queue-1', type: 'QueueGridWidget', position: { colSpan: 1, rowSpan: 1 } },
        ],
      },
    ],
  },
  {
    id: 'events',
    label: 'Event Organizers',
    defaultStationLabel: 'Gate Scanner',
    visitorLabel: 'Attendee',
    visitorLabelPlural: 'Attendees',
    ticketLabel: 'Pass',
    providerLabel: 'Host',
    safetyBannerLabel: 'VIP / Dietary Alert',
    roles: [
      {
        id: 'scanner',
        label: 'Gate / Hospitality Scanner',
        stationLabel: 'Gate Scanner',
        mode: 'focus',
        actions: ['scan_qr', 'complete', 'hold', 'transfer'],
        recordTemplates: ['pickup_check'],
        timerPresetsMinutes: [5, 10],
        quickNoteChips: ['Checked in', 'Meal redeemed', 'Swag issued', 'VIP escorted'],
        widgets: [
          { id: 'current-1', type: 'CurrentTicketWidget', position: { colSpan: 1, rowSpan: 2 } },
          { id: 'pipeline-1', type: 'VisitPipelineWidget', position: { colSpan: 2, rowSpan: 1 } },
          { id: 'queue-1', type: 'QueueGridWidget', position: { colSpan: 2, rowSpan: 1 } },
        ],
      },
    ],
  },
  {
    id: 'retail',
    label: 'Retail & Professional Offices',
    defaultStationLabel: 'Clienteling Desk',
    visitorLabel: 'Customer',
    visitorLabelPlural: 'Customers',
    ticketLabel: 'Ticket',
    providerLabel: 'Associate',
    roles: [
      {
        id: 'associate',
        label: 'Sales / Pickup / Advisor',
        stationLabel: 'Clienteling Desk',
        mode: 'split',
        actions: ['scan_qr', 'call_next', 'start', 'complete', 'hold', 'upsell', 'payment', 'whatsapp', 'attach_photo', 'ai_brief'],
        recordTemplates: ['pickup_check', 'general_note'],
        timerPresetsMinutes: [10, 15, 30],
        quickNoteChips: ['Order verified', 'ID checked', 'Curbside handed off', 'Follow-up scheduled'],
        widgets: [
          { id: 'current-1', type: 'CurrentTicketWidget', position: { colSpan: 1, rowSpan: 2 } },
          { id: 'pipeline-1', type: 'VisitPipelineWidget', position: { colSpan: 2, rowSpan: 1 } },
          { id: 'record-1', type: 'StructuredRecordWidget', position: { colSpan: 1, rowSpan: 1 }, config: { templateKey: 'pickup_check' } },
          { id: 'history-1', type: 'CustomerHistoryWidget', position: { colSpan: 1, rowSpan: 1 } },
          { id: 'queue-1', type: 'QueueGridWidget', position: { colSpan: 2, rowSpan: 1 } },
        ],
      },
    ],
  },
  {
    id: 'general',
    label: 'General Service',
    defaultStationLabel: 'Station',
    visitorLabel: 'Customer',
    visitorLabelPlural: 'Customers',
    ticketLabel: 'Ticket',
    providerLabel: 'Staff',
    roles: [
      {
        id: 'default',
        label: 'Frontline Staff',
        stationLabel: 'Station',
        mode: 'split',
        actions: ['call_next', 'start', 'complete', 'hold', 'skip', 'no_show', 'transfer', 'payment', 'whatsapp', 'scan_qr', 'ai_brief'],
        recordTemplates: ['general_note'],
        timerPresetsMinutes: [10, 15, 30],
        quickNoteChips: ['Served smoothly', 'Follow-up requested', 'Waiting on customer'],
        widgets: [
          { id: 'current-1', type: 'CurrentTicketWidget', position: { colSpan: 1, rowSpan: 2 } },
          { id: 'pipeline-1', type: 'VisitPipelineWidget', position: { colSpan: 2, rowSpan: 1 } },
          { id: 'history-1', type: 'CustomerHistoryWidget', position: { colSpan: 1, rowSpan: 1 } },
          { id: 'schedule-1', type: 'ScheduleWidget', position: { colSpan: 1, rowSpan: 1 } },
          { id: 'queue-1', type: 'QueueGridWidget', position: { colSpan: 2, rowSpan: 1 } },
        ],
      },
    ],
  },
];

export function resolveCanonicalIndustry(raw?: string | null): CanonicalIndustrySpec {
  const s = (raw || '').toLowerCase();
  if (/health|clinic|hospital|medical|doctor|dent|pharma|lab|diagnos/.test(s)) {
    return CANONICAL_INDUSTRIES[0];
  }
  if (/food|restaurant|cafe|fastfood|dining|cater|kitchen|bar/.test(s)) {
    return CANONICAL_INDUSTRIES[1];
  }
  if (/salon|barber|beauty|spa|wellness|groom|aesthetic|massage/.test(s)) {
    return CANONICAL_INDUSTRIES[2];
  }
  if (/bank|finance|insurance|visa|gov|civic|credit|loan/.test(s)) {
    return CANONICAL_INDUSTRIES[3];
  }
  if (/auto|repair|mechanic|garage|tech|workshop|service_bay|vehicle/.test(s)) {
    return CANONICAL_INDUSTRIES[4];
  }
  if (/event|conference|festival|invite|venue|exhibition|concert/.test(s)) {
    return CANONICAL_INDUSTRIES[5];
  }
  if (/retail|shop|store|legal|office|consult|account|logistics|pickup|educat|fitness|gym/.test(s)) {
    return CANONICAL_INDUSTRIES[6];
  }
  return CANONICAL_INDUSTRIES[7];
}

