import { customerCanSkip, mainLine, routeFrom } from '../stage-route';
import { VisitStepService } from '../visit-step.service';

const DECLINED = { outcome: 'Quote declined' };
const REWORK = { outcome: 'Needs more work' };
const stage = (n: number, transitions: any[] = []) => ({
  id: `stage-${n}`,
  stepOrder: n,
  name: `Stage ${n}`,
  type: 'SERVICE',
  transitions,
});
// Check-in, quote, work, test, ready: as in the car service template.
const theStages: any[] = [
  stage(1),
  stage(2, [{ toStepId: 'stage-5', condition: DECLINED }]),
  stage(3),
  stage(4, [{ toStepId: 'stage-3', condition: REWORK }]),
  stage(5),
];

describe('routeFrom', () => {
  const ctx = (outcome?: string) => ({ outcome }) as any;
  it('follows a matching rule, and otherwise carries on in order', () => {
    expect(routeFrom(theStages[1].transitions, ctx('Quote declined'))).toEqual([
      'stage-5',
    ]);
    expect(
      routeFrom(theStages[1].transitions, ctx('Quote approved')),
    ).toBeNull();
    expect(routeFrom([], ctx())).toBeNull();
  });
  it('lets a matching rule beat the usual next stage', () => {
    const rules = [
      { toStepId: 'usual' },
      { toStepId: 'other', condition: DECLINED },
      { toStepId: null, condition: REWORK },
    ];
    expect(routeFrom(rules, ctx('Quote declined'))).toEqual(['other']);
    expect(routeFrom(rules, ctx('anything'))).toEqual(['usual']);
    expect(routeFrom(rules, ctx('Needs more work'))).toEqual([]);
  });
});

describe('mainLine', () => {
  it('keeps every stage when rules only make shortcuts', () => {
    expect(mainLine(theStages)).toEqual(theStages);
  });
  it('leaves out a stage that only a rule can reach', () => {
    const list = [
      stage(1, [
        { toStepId: 'stage-2' },
        { toStepId: 'stage-3', condition: DECLINED },
      ]),
      stage(2, [{ toStepId: 'stage-4' }]),
      stage(3),
      stage(4),
    ];
    expect(mainLine(list).map((s) => s.stepOrder)).toEqual([1, 2, 4]);
  });
});

/** A visit held in memory, with every stage lined up as a new visit has it. */
function visitAt(
  current: number,
  {
    timesActivated = 1,
    flowId = 'f1',
    /** Job title of whoever finishes the stage. */
    title = 'Mechanic',
    team = ['Mechanic'],
    stages = theStages,
  }: {
    timesActivated?: number;
    flowId?: string | null;
    title?: string;
    team?: string[];
    stages?: typeof theStages;
  } = {},
) {
  const steps = stages.map((s) => ({
    id: `step-${s.stepOrder}`,
    visitId: 'v1',
    tenantId: 't1',
    templateStepId: s.id,
    stepOrder: s.stepOrder,
    type: s.type,
    status: s.stepOrder <= current ? 'DONE' : 'PENDING',
  }));
  const tx: any = {
    $queryRaw: jest.fn(),
    user: {
      findUnique: jest.fn().mockResolvedValue({ id: 'u1', role: 'STAFF' }),
    },
    staff: {
      findMany: jest
        .fn()
        .mockResolvedValue(team.map((t) => ({ title: t, skills: [] }))),
      findFirst: jest.fn().mockResolvedValue({ title, skills: [] }),
    },
    visitStep: {
      findUnique: jest.fn().mockResolvedValue({
        ...steps[current - 1],
        templateStep: { ...stages[current - 1], flowId },
      }),
      findMany: jest.fn(({ where, select, include }) =>
        Promise.resolve(
          select || include
            ? steps.map((s, i) => ({ ...s, templateStep: stages[i] }))
            : steps.filter((s) =>
                where.status?.in
                  ? where.status.in.includes(s.status)
                  : s.status === where.status,
              ),
        ),
      ),
      findFirst: jest.fn(({ where }) =>
        Promise.resolve(
          steps.find((s) => s.templateStepId === where.templateStepId),
        ),
      ),
      update: jest.fn(({ where, data }) =>
        Promise.resolve(
          Object.assign(
            steps.find((s) => s.id === where.id)!,
            data,
          ),
        ),
      ),
      updateMany: jest.fn(({ where, data }) => {
        steps
          .filter((s) => where.id.in.includes(s.id))
          .forEach((s) => Object.assign(s, data));
      }),
      count: jest.fn().mockResolvedValue(0),
    },
    visitStepEvent: {
      create: jest.fn(),
      createMany: jest.fn(),
      count: jest.fn().mockResolvedValue(timesActivated),
    },
    flowStepTemplate: { findMany: jest.fn().mockResolvedValue(stages) },
    visit: {
      findUnique: jest
        .fn()
        .mockResolvedValue({ id: 'v1', tenantId: 't1', operatorId: 'u1' }),
      update: jest.fn(),
    },
    outboxEvent: { create: jest.fn() },
  };
  const service = new VisitStepService(
    { $transaction: (fn: any) => fn(tx) } as any,
    {} as any,
  );
  return {
    finish: async (outcome?: string) => {
      await service.evaluateNextSteps('v1', `step-${current}`, outcome, 'u1');
      return steps.map((s) => s.status).join(' ');
    },
    lastVisitUpdate: () => tx.visit.update.mock.lastCall[0].data,
  };
}

describe('what a visit does after a stage', () => {
  it('goes to the next stage when no rule applies', async () => {
    expect(await visitAt(2).finish('Quote approved')).toBe(
      'DONE DONE ACTIVE PENDING PENDING',
    );
  });

  it('jumps ahead by rule and skips the stages in between', async () => {
    expect(await visitAt(2).finish('Quote declined')).toBe(
      'DONE DONE SKIPPED SKIPPED ACTIVE',
    );
  });

  it('goes back for more work and comes through the test again', async () => {
    expect(await visitAt(4).finish('Needs more work')).toBe(
      'DONE DONE ACTIVE PENDING PENDING',
    );
  });

  it('stops going round after five times and carries on', async () => {
    expect(
      await visitAt(4, { timesActivated: 5 }).finish('Needs more work'),
    ).toBe('DONE DONE DONE DONE ACTIVE');
  });

  it('keeps to its own stages when the journey is replaced meanwhile', async () => {
    expect(await visitAt(2, { flowId: null }).finish('Quote approved')).toBe(
      'DONE DONE ACTIVE PENDING PENDING',
    );
    expect(await visitAt(2, { flowId: null }).finish('Quote declined')).toBe(
      'DONE DONE SKIPPED SKIPPED ACTIVE',
    );
  });
});

describe('a stage for somebody else', () => {
  const stages = theStages.map((s) =>
    s.id === 'stage-3' ? { ...s, allowedStaffRoles: ['Doctor'] } : s,
  );
  const team = ['Nurse', 'Doctor'];

  it('puts the customer back in the line, for that person', async () => {
    const visit = visitAt(2, { stages, team, title: 'Nurse' });
    expect(await visit.finish()).toBe('DONE DONE QUEUED PENDING PENDING');
    expect(visit.lastVisitUpdate()).toMatchObject({
      currentState: 'WAITING',
      currentStepId: 'step-3',
      operatorId: null,
    });
  });

  it('carries straight on when they do both, or when nobody has that title', async () => {
    const straightOn = 'DONE DONE ACTIVE PENDING PENDING';
    expect(await visitAt(2, { stages, team, title: 'Doctor' }).finish()).toBe(
      straightOn,
    );
    expect(
      await visitAt(2, { stages, team: ['Nurse'], title: 'Nurse' }).finish(),
    ).toBe(straightOn);
  });
});

describe('what a customer may leave out', () => {
  const stage = (over: object) => ({
    type: 'SERVICE',
    trigger: 'MANUAL_STAFF',
    isOptional: true,
    ...over,
  });
  it('is only what they do themselves', () => {
    expect(customerCanSkip(stage({ type: 'FORM' }))).toBe(true);
    expect(customerCanSkip(stage({ trigger: 'MANUAL_CUSTOMER' }))).toBe(true);
    expect(customerCanSkip(stage({}))).toBe(false);
    expect(customerCanSkip(stage({ type: 'PAYMENT' }))).toBe(false);
    expect(customerCanSkip(stage({ type: 'FORM', isOptional: false }))).toBe(
      false,
    );
    expect(customerCanSkip(null)).toBe(false);
  });
});
