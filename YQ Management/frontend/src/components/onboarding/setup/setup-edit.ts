import type { SetupPlan, SetupQuestion, SetupService, SetupStage, SetupStageKind } from '@yq/shared';

export const STAGE_KIND_NAMES: Record<SetupStageKind, string> = {
  help: 'Someone helps them',
  collect: 'They collect something',
  wait: 'They wait a set time',
  check: 'Your team checks something',
  form: 'They answer questions',
  order: 'They choose from a list',
};

export const blankQuestion = (): SetupQuestion => ({ ask: '', kind: 'text', options: [], must: false });

export const blankStage = (): SetupStage => ({
  name: '',
  kind: 'help',
  customer: '',
  staff: '',
  who: '',
  where: '',
  minutes: 10,
  count: 1,
  unit: '',
  scan: false,
  optional: false,
  results: [],
  questions: [],
  items: [],
});

export const blankService = (): SetupService => ({
  name: '',
  about: '',
  minutes: 30,
  price: null,
  book: true,
  walkIn: true,
  party: false,
  spots: 1,
  questions: [],
  stages: [],
});

export const blankPlan = (): SetupPlan => ({
  businessType: '',
  summary: '',
  services: [blankService()],
  pay: 'end',
  seating: null,
  welcome: { title: '', message: '' },
  hours: null,
});

export const replaceAt = <T>(rows: T[], index: number, row: T): T[] => rows.map((r, i) => (i === index ? row : r));
export const removeAt = <T>(rows: T[], index: number): T[] => rows.filter((_, i) => i !== index);
export const move = <T>(rows: T[], from: number, by: -1 | 1): T[] => {
  const to = from + by;
  if (to < 0 || to >= rows.length) return rows;
  const next = [...rows];
  [next[from], next[to]] = [next[to], next[from]];
  return next;
};

/** A step with new facts. Results that lead to it follow when its name changes. */
export function withStage(stages: SetupStage[], index: number, stage: SetupStage): SetupStage[] {
  const old = stages[index].name;
  const next = replaceAt(stages, index, stage);
  return !old || old === stage.name ? next : pointing(next, old, stage.name);
}

/** Without a step. Results that led to it go on to the next one. */
export const withoutStage = (stages: SetupStage[], index: number): SetupStage[] =>
  pointing(removeAt(stages, index), stages[index].name, '');

const pointing = (stages: SetupStage[], from: string, to: string): SetupStage[] =>
  stages.map((s) =>
    s.results.some((r) => r.to === from) ? { ...s, results: s.results.map((r) => (r.to === from ? { ...r, to } : r)) } : s,
  );

export interface SetupProblem {
  service: number;
  text: string;
}

/** What still has to be filled in before this can be created. */
export function setupProblems(plan: SetupPlan): SetupProblem[] {
  const out: SetupProblem[] = [];
  const names = new Set<string>();
  plan.services.forEach((s, service) => {
    const name = s.name.trim();
    const add = (text: string) => out.push({ service, text });
    if (!name) add('Give this service a name.');
    else if (names.has(name.toLowerCase())) add(`Two services are called “${name}”. Give one another name.`);
    names.add(name.toLowerCase());
    if (!s.book && !s.walkIn) add('Choose how customers get this: by booking, by walking in, or both.');
    if (s.questions.some((q) => !q.ask.trim())) add('A question is empty. Write it or take it out.');
    const steps = new Set<string>();
    for (const stage of s.stages) {
      const step = stage.name.trim();
      if (!step) add('A step has no name. Name it or take it out.');
      else if (steps.has(step.toLowerCase())) add(`Two steps are called “${step}”. Give one another name.`);
      steps.add(step.toLowerCase());
      if (stage.kind === 'form' && !stage.questions.some((q) => q.ask.trim())) add(`Add a question to “${step || 'the form'}”.`);
      if (stage.kind === 'order' && !stage.items.some((i) => i.name.trim())) add(`Add something to choose in “${step || 'the list'}”.`);
    }
  });
  return out;
}
