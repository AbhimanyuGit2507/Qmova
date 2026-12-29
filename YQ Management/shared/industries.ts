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
  /** Hint in the staff notes box. */
  notesPlaceholder: string;
  roles: RoleStationPreset[];
}

export const CANONICAL_INDUSTRIES: readonly CanonicalIndustrySpec[] = [
  {
    id: 'healthcare',
    label: 'Clinics & Healthcare',
    defaultStationLabel: 'Consulting room',
    visitorLabel: 'Patient',
    visitorLabelPlural: 'Patients',
    ticketLabel: 'Token',
    providerLabel: 'Clinician',
    safetyBannerLabel: 'Allergies & Clinical Alerts',
    notesPlaceholder: 'e.g. Needs a wheelchair, allergic to penicillin',
    roles: [
      {
        id: 'doctor',
        label: 'Doctor / Physician',
        stationLabel: 'Consulting room',
        mode: 'split',
        actions: ['call_next', 'start', 'complete', 'hold', 'transfer', 'no_show', 'payment', 'whatsapp', 'attach_photo', 'voice_note', 'ai_brief'],
        recordTemplates: ['soap', 'vitals', 'rx'],
        timerPresetsMinutes: [10, 15, 20, 30],
        quickNoteChips: ['See again in 1 week', 'Tests ordered', 'Can go home', 'Referred to a specialist'],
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
        quickNoteChips: ['Readings normal', 'Urgent, see soon', 'Fever', 'Ready for the doctor'],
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
        quickNoteChips: ['Sample taken', 'Medicine given', 'Explained the dose', 'Waiting for results'],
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
    notesPlaceholder: 'e.g. Nut allergy, high chair, birthday',
    roles: [
      {
        id: 'waiter',
        label: 'Waiter / Server',
        stationLabel: 'Floor Station',
        mode: 'focus',
        actions: ['call_next', 'start', 'complete', 'hold', 'upsell', 'payment', 'whatsapp', 'transfer'],
        recordTemplates: ['order_note'],
        timerPresetsMinutes: [10, 15, 25, 40],
        quickNoteChips: ['Drinks and menu given', 'Mains ordered', 'Asked for the bill', 'Kitchen knows about the allergy'],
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
        quickNoteChips: ['Cooking now', 'Ready to serve', 'Needs a waiter', 'Item sold out, swapped'],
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
    notesPlaceholder: 'e.g. Sensitive scalp, same colour as last time',
    roles: [
      {
        id: 'stylist',
        label: 'Stylist / Colorist / Therapist',
        stationLabel: 'Stylist Chair',
        mode: 'focus',
        actions: ['call_next', 'start', 'complete', 'hold', 'upsell', 'payment', 'attach_photo', 'voice_note', 'whatsapp'],
        recordTemplates: ['formula', 'general_note'],
        timerPresetsMinutes: [15, 25, 35, 45],
        quickNoteChips: ['Colour is developing', 'Patch test clear', 'Suggested a product', 'Book again in 6 weeks'],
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
    notesPlaceholder: 'e.g. Bringing ID and proof of address',
    roles: [
      {
        id: 'teller',
        label: 'Teller / Advisor',
        stationLabel: 'Teller Window',
        mode: 'split',
        actions: ['call_next', 'start', 'complete', 'hold', 'skip', 'no_show', 'transfer', 'whatsapp', 'attach_photo', 'ai_brief'],
        recordTemplates: ['kyc', 'general_note'],
        timerPresetsMinutes: [5, 10, 20],
        quickNoteChips: ['ID checked', 'Passed to an adviser', 'Documents missing, coming back', 'Signed'],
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
    notesPlaceholder: 'e.g. Brakes squeak, keys at reception',
    roles: [
      {
        id: 'mechanic',
        label: 'Mechanic / Technician',
        stationLabel: 'Service Bay',
        mode: 'focus',
        actions: ['start', 'complete', 'hold', 'transfer', 'attach_photo', 'voice_note', 'upsell', 'whatsapp'],
        recordTemplates: ['inspection', 'general_note'],
        timerPresetsMinutes: [20, 45, 60, 90],
        quickNoteChips: ['Waiting for parts', 'Waiting for the customer', 'Tested', 'Ready to collect'],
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
    defaultStationLabel: 'Gate',
    visitorLabel: 'Attendee',
    visitorLabelPlural: 'Attendees',
    ticketLabel: 'Pass',
    providerLabel: 'Host',
    safetyBannerLabel: 'VIP / Dietary Alert',
    notesPlaceholder: 'e.g. VIP guest, vegetarian',
    roles: [
      {
        id: 'scanner',
        label: 'Gate / Hospitality Scanner',
        stationLabel: 'Gate',
        mode: 'focus',
        actions: ['scan_qr', 'complete', 'hold', 'transfer'],
        recordTemplates: ['pickup_check'],
        timerPresetsMinutes: [5, 10],
        quickNoteChips: ['Checked in', 'Meal given', 'Gift bag given', 'VIP taken in'],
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
    defaultStationLabel: 'Shop floor',
    visitorLabel: 'Customer',
    visitorLabelPlural: 'Customers',
    ticketLabel: 'Ticket',
    providerLabel: 'Associate',
    notesPlaceholder: 'e.g. Collecting order 1042',
    roles: [
      {
        id: 'associate',
        label: 'Sales / Pickup / Advisor',
        stationLabel: 'Shop floor',
        mode: 'split',
        actions: ['scan_qr', 'call_next', 'start', 'complete', 'hold', 'upsell', 'payment', 'whatsapp', 'attach_photo', 'ai_brief'],
        recordTemplates: ['pickup_check', 'general_note'],
        timerPresetsMinutes: [10, 15, 30],
        quickNoteChips: ['Order checked', 'ID checked', 'Taken to the car', 'Follow-up booked'],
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
    notesPlaceholder: 'e.g. Anything the next person should know',
    roles: [
      {
        id: 'default',
        label: 'Frontline Staff',
        stationLabel: 'Station',
        mode: 'split',
        actions: ['call_next', 'start', 'complete', 'hold', 'skip', 'no_show', 'transfer', 'payment', 'whatsapp', 'scan_qr', 'ai_brief'],
        recordTemplates: ['general_note'],
        timerPresetsMinutes: [10, 15, 30],
        quickNoteChips: ['All done', 'Needs a follow-up', 'Waiting for the customer'],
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

/** Every business type a workspace can be saved with, and the desk it gets. */
const TYPES: Record<CanonicalIndustryId, string[]> = {
  healthcare: [
    'healthcare', 'hospital', 'general_practice', 'dental_clinic', 'specialist_clinic', 'pharmacy',
    'physio_allied', 'hospital_outpatient', 'gp_clinic', 'optometrist', 'veterinary_clinic',
  ],
  restaurant: [
    'restaurant', 'fastfood', 'catering', 'dine_in_restaurant', 'qsr_takeaway', 'cafe_bakery',
    'restaurant_dine_in', 'fast_food_qsr', 'catering_events', 'food_truck',
  ],
  salon: ['salon', 'hair_salon', 'barbershop', 'nail_bar', 'spa_wellness', 'spa_massage', 'skin_brow_studio'],
  banking: [
    'bank', 'visa', 'retail_bank', 'insurance_agency', 'insurance', 'financial_advisor', 'licensing_center',
    'civic_services', 'visa_office', 'home_affairs', 'licensing_authority', 'municipal_services',
    'municipal_office', 'credit_lender',
  ],
  repair: ['auto_repair_shop', 'panel_beater', 'car_wash', 'service_centre', 'device_repair'],
  events: ['conference_expo', 'wedding_seating', 'private_event', 'concert_venue', 'sports_event', 'festival_concert', 'gala_staff_event'],
  retail: ['retail_store', 'specialty_retail', 'click_collect', 'phone_store'],
  general: [
    'general', 'other', 'logistics', 'hotel_resort', 'hotel', 'guest_house', 'gym_fitness_center', 'gym',
    'sports_facility', 'sports_club', 'warehouse_distribution', 'courier_depot', 'post_office',
    'student_services', 'university_admin', 'exam_centre', 'training_centre', 'law_firm', 'accounting_firm',
    'accounting', 'corporate_office', 'hr_department', 'visitor_management',
  ],
};

const INDUSTRY_OF_TYPE = new Map(
  (Object.keys(TYPES) as CanonicalIndustryId[]).flatMap((id) => TYPES[id].map((type) => [type, id] as const)),
);

/** For types typed by hand: whole words only, so a barber is not a bar. */
const WORDS: [CanonicalIndustryId, RegExp][] = [
  ['healthcare', /health|clinic|hospital|medical|doctor|dental|dentist|pharma|physio|optomet|optician|\bvet(s|erinary)?\b|\blab(s|oratory)?\b|diagnos/],
  ['salon', /salon|barber|beauty|\bspa\b|groom|aesthetic|massage|\bnails?\b/],
  ['restaurant', /food|restaurant|caf[eé]|dining|cater|kitchen|\bbar\b/],
  ['banking', /\bbank|finance|insurance|visa|government|\bgov\b|civic|credit|\bloans?\b/],
  ['repair', /\bauto|repair|mechanic|garage|workshop|vehicle|\bcar\b/],
  ['events', /event|conference|festival|venue|exhibition|concert|wedding|banquet|\bgala\b|graduation/],
  ['retail', /retail|\bshop\b|\bstore\b|pickup/],
];

/** True when `raw` is a type the product knows, not a guess from its words. */
export const isKnownBusinessType = (raw: string): boolean => INDUSTRY_OF_TYPE.has(raw);

export function resolveCanonicalIndustry(raw?: string | null): CanonicalIndustrySpec {
  const type = (raw || '').toLowerCase().trim();
  const words = type.replace(/_/g, ' ');
  const id = INDUSTRY_OF_TYPE.get(type) ?? WORDS.find(([, re]) => re.test(words))?.[0] ?? 'general';
  return CANONICAL_INDUSTRIES.find((i) => i.id === id)!;
}

/** A car or a device stays until it is done, so work goes on for days. */
export const workTakesDays = (businessType?: string | null): boolean =>
  resolveCanonicalIndustry(businessType).id === 'repair';

/** The desk that fits a person: matched on their job title, else the industry's main one. */
export function deskFor(industry: CanonicalIndustrySpec, jobTitle?: string | null): RoleStationPreset {
  const title = (jobTitle || '').toLowerCase();
  return (
    industry.roles.find((r) => r.label.toLowerCase().split(/[^a-z]+/).some((w) => w.length > 2 && title.includes(w))) ??
    industry.roles[0]
  );
}
