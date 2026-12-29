import { expect, test } from '@playwright/test';
import { readSetupPlan, type SetupPlan } from '@yq/shared';
import { emptySetup, defaultSaved, hoursFor, loadSaved, persistSaved } from '../../src/components/onboarding/onboarding-state';
import { blankPlan, blankStage, move, setupProblems, withStage, withoutStage } from '../../src/components/onboarding/setup/setup-edit';
import { screensOf } from '../../src/components/onboarding/setup/preview-screens';

const garage = () =>
  readSetupPlan({
    services: [
      {
        name: 'Repair',
        questions: [{ ask: 'Registration number', must: true }],
        stages: [
          { name: 'Quote', results: [{ name: 'Yes', to: 'Fix' }, { name: 'No', to: 'Collect' }] },
          { name: 'Fix' },
          { name: 'Collect' },
        ],
      },
    ],
    pay: 'end',
  }) as SetupPlan;

test.describe('editing a set-up', () => {
  test('results follow a step that gets another name, and skip one that is taken out', () => {
    const { stages } = garage().services[0];
    const renamed = withStage(stages, 1, { ...stages[1], name: 'Mend' });
    expect(renamed[0].results.map((r) => r.to)).toEqual(['Mend', 'Collect']);
    expect(withoutStage(stages, 2)[0].results.map((r) => r.to)).toEqual(['Fix', '']);
    // The step before is not touched.
    expect(stages[0].results.map((r) => r.to)).toEqual(['Fix', 'Collect']);
  });

  test('moving stops at both ends', () => {
    expect(move([1, 2, 3], 0, 1)).toEqual([2, 1, 3]);
    expect(move([1, 2, 3], 0, -1)).toEqual([1, 2, 3]);
    expect(move([1, 2, 3], 2, 1)).toEqual([1, 2, 3]);
  });

  test('says what is missing, in the right service', () => {
    expect(setupProblems(garage())).toEqual([]);
    expect(setupProblems(blankPlan()).map((p) => p.text)).toEqual(['Give this service a name.']);
    const plan = garage();
    plan.services.push({ ...plan.services[0], name: ' repair ', book: false, walkIn: false, questions: [], stages: [{ ...blankStage(), name: 'Form', kind: 'form' }, blankStage()] });
    const problems = setupProblems(plan);
    expect(problems.every((p) => p.service === 1)).toBe(true);
    expect(problems.map((p) => p.text).join(' ')).toMatch(/Two services.*by booking.*Add a question to “Form”.*no name/);
  });
});

test.describe('the phone in the preview', () => {
  const kinds = (plan: SetupPlan) => screensOf(plan, 0).map((s) => s.kind).join(' ');
  test('shows the visit in the order it happens', () => {
    expect(kinds(garage())).toBe('choose questions ticket stage stage stage pay thanks');
    expect(kinds({ ...garage(), pay: 'arrival' })).toBe('choose questions pay ticket stage stage stage thanks');
    expect(kinds({ ...garage(), pay: 'none', seating: { title: '', date: null, tables: 2, seats: 8 } })).toBe('seat choose questions ticket stage stage stage thanks');
  });
  test('asks how many are coming, and leaves out empty questions', () => {
    const plan = garage();
    plan.services[0] = { ...plan.services[0], party: true, questions: [{ ask: ' ', kind: 'text', options: [], must: false }] };
    const asked = screensOf(plan, 0).find((s) => s.kind === 'questions');
    expect(asked && 'questions' in asked && asked.questions.map((q) => q.ask)).toEqual(['How many people are coming?']);
    // A service that was just taken out.
    expect(screensOf(plan, 5).length).toBeGreaterThan(0);
  });
});

test.describe('what is kept when the page is closed', () => {
  const store = new Map<string, string>();
  test.beforeEach(() => {
    store.clear();
    Object.assign(globalThis, {
      window: { localStorage: { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => store.set(k, v), removeItem: (k: string) => store.delete(k) } },
    });
  });
  test.afterEach(() => {
    delete (globalThis as { window?: unknown }).window;
  });

  test('everything comes back', () => {
    const saved = { ...defaultSaved(), phase: 'location' as const, setup: { ...emptySetup(), plan: garage(), said: ['we fix cars'] } };
    persistSaved(saved);
    expect(loadSaved()).toEqual(saved);
  });

  test('a later step without services goes back to the services', () => {
    persistSaved({ ...defaultSaved(), phase: 'plan' });
    expect(loadSaved().phase).toBe('setup');
    store.set('onboarding_v5', '{"phase":"offering","setup":{"plan":{"services":"x"}}}');
    expect(loadSaved()).toMatchObject({ phase: 'welcome', setup: { plan: null } });
    store.set('onboarding_v5', 'oops');
    expect(loadSaved().phase).toBe('welcome');
  });

  test('hours: their own first, then what they told Copilot, then what is usual', () => {
    const { business, location } = defaultSaved();
    const told = readSetupPlan({ services: [{ name: 'A' }], hours: { monday: '10:00-11:00' } }) as SetupPlan;
    expect(hoursFor(location, { ...emptySetup(), plan: told }, business).monday).toEqual([{ start: '10:00', end: '11:00' }]);
    expect(hoursFor(location, emptySetup(), business).monday.length).toBeGreaterThan(0);
    const own = { ...told.hours!, monday: [] };
    expect(hoursFor({ ...location, hours: own }, { ...emptySetup(), plan: told }, business).monday).toEqual([]);
  });
});
