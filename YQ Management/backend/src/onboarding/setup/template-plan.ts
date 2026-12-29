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
  'and the our we for with that they them their have has from into one two run runs small big business customers customer people come take want need which where when then after before also only each per all any are who get give'.split(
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

/** The ready-made set-up closest to somebody's words, for when no model answers. */
export function planFromWords(words: string): SetupPlan | null {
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
