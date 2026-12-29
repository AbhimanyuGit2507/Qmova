import {
  readSetupPlan,
  resolveCanonicalIndustry,
  suggestedWeek,
  type SetupPlan,
  type SetupStageKind,
} from '@yq/shared';
import {
  BUSINESS_CATALOG,
  type BusinessSubType,
  findSubType,
  startsWithPartySize,
} from '../../service-flow/business-catalog';
import {
  getTemplate,
  type StepTemplateData,
} from '../../service-flow/industry-templates';

const KIND: Record<string, SetupStageKind> = {
  SERVICE: 'help',
  COLLECTION: 'collect',
  WAITING_PERIOD: 'wait',
  CHECKPOINT: 'check',
};

const stageOf = (step: StepTemplateData) => ({
  name: step.name,
  // The menu of a template is an example, so the team takes the order at first.
  kind: KIND[step.type] ?? 'help',
  customer: step.customerInstruction,
  staff: step.staffInstruction,
  who: step.allowedStaffRoles?.[0],
  minutes: step.expectedDuration,
  count: step.entitlementFixed,
  unit: step.entitlementUnit,
  scan: step.requiresQrScan,
  optional: step.isOptional,
  results: step.outcomeOptions?.map((name) => ({
    name,
    to: step.goTo?.[name],
  })),
});

/** A ready-made set-up for one kind of business, or null when there is none. */
export function planFromTemplate(key: string): SetupPlan | null {
  const type = findSubType(key);
  if (!type) return null;
  const steps = getTemplate(type.flowTemplateKey)?.steps ?? [];
  return readSetupPlan({
    businessType: key,
    summary: type.description,
    services: type.services.map((s) => ({
      name: s.name,
      about: s.description,
      minutes: s.expectedDuration,
      book: s.allowAppointments ?? false,
      walkIn: true,
      party: startsWithPartySize(key, s.name),
      stages: steps
        .filter((step) => s.stages?.includes(step.name))
        .map((step) => stageOf(step)),
    })),
    pay: 'end',
    seating: key === 'wedding_seating' ? { tables: 10, seats: 10 } : null,
    hours: suggestedWeek(resolveCanonicalIndustry(key).id),
  });
}

const STOP = new Set(
  'and the our we for with that they them their have has from into one two run runs small big business customers customer people come take want need which where when then after before also only each per all any are who get give service shop set add price open time day name make office place centre'.split(
    ' ',
  ),
);
const wordsIn = (text: string) =>
  (text.toLowerCase().match(/[a-z]{3,}/g) ?? [])
    .filter((w) => !STOP.has(w))
    // haircuts and haircut, bookings and booking
    .map((w) => (w.length > 4 ? w.replace(/(es|s)$/, '') : w));

const weights = (type: BusinessSubType) => {
  const out = new Map<string, number>();
  const add = (text: string, weight: number) => {
    for (const w of wordsIn(text))
      out.set(w, Math.max(out.get(w) ?? 0, weight));
  };
  add(type.key.replace(/_/g, ' '), 4);
  add(type.name, 4);
  add(type.services.map((s) => s.name).join(' '), 2);
  add(type.description, 1);
  return out;
};

/** What owners call it when that is not in the name of a set-up. The first match
 *  counts, so an event at a restaurant comes before the restaurant. */
const CALLED: [RegExp, string][] = [
  [/wedding|seating plan|bruilof|शादी/i, 'wedding_seating'],
  [/\bstaff (day|party)|year.end|gala\b/i, 'gala_staff_event'],
  [/festival|concert/i, 'festival_concert'],
  [/conference|\bexpo\b|exhibition/i, 'conference_expo'],
  [/dentist|dental|tandarts|\bteeth/i, 'dental_clinic'],
  [/\bvets?\b|veterinar/i, 'veterinary_clinic'],
  [/physio|chiropract/i, 'physio_allied'],
  [/optometr|optician|eye test/i, 'optometrist'],
  [/pharmac|dispensary|apteek/i, 'pharmacy'],
  [/\bhospital/i, 'hospital_outpatient'],
  [
    /\bdoctor|\bgp\b|\bclinic|vaccin|injection|dokter|क्लिनिक|डॉक्टर/i,
    'general_practice',
  ],
  [/panel ?beat|collision/i, 'panel_beater'],
  [/car ?wash|valet/i, 'car_wash'],
  [/\b(phone|laptop|computer|screen) repair/i, 'device_repair'],
  [
    /mechanic|garage|tyre|\b(service|repair|fix)s? (your )?(cars?|vehicles?)/i,
    'auto_repair_shop',
  ],
  [/driving licen|learner.?s? licen/i, 'licensing_center'],
  [/\bvisas?\b/i, 'visa_office'],
  [/passport|birth certificate|home affairs|\bcivic/i, 'civic_services'],
  [/municipal/i, 'municipal_office'],
  [/barber|beard/i, 'barbershop'],
  [/\bnails?\b|manicure/i, 'nail_bar'],
  [/\bspa\b|massage/i, 'spa_wellness'],
  [/facial|\bbrow|\blash|\bskin/i, 'skin_brow_studio'],
  [/hair|braid|salon/i, 'hair_salon'],
  [/yoga|pilates|\bgym|fitness|personal train/i, 'gym_fitness_center'],
  [/lawyer|attorney|legal/i, 'law_firm'],
  [/accountant|\btax(es)?\b|bookkeep/i, 'accounting_firm'],
  [/universit|college|\bstudents?\b/i, 'student_services'],
  [/\bbank\b/i, 'retail_bank'],
  [/restaurant|bistro/i, 'dine_in_restaurant'],
  [/warehouse|\btrucks?\b.*(load|dock)/i, 'warehouse_distribution'],
];

export const CALLED_TYPES = CALLED.map(([, type]) => type);

/** The ready-made set-up closest to somebody's words, for when no model answers. */
export function planFromWords(words: string): SetupPlan | null {
  const called = CALLED.find(([name]) => name.test(words));
  if (called) return planFromTemplate(called[1]);
  const said = new Set(wordsIn(words));
  const scored = BUSINESS_CATALOG.flatMap((i) => i.subTypes)
    .map((type) => {
      let score = 0;
      for (const [word, weight] of weights(type))
        if (said.has(word)) score += weight;
      return { key: type.key, score };
    })
    .sort((a, b) => b.score - a.score);
  // One vague word in common is a coincidence.
  return scored[0].score >= 4 ? planFromTemplate(scored[0].key) : null;
}
