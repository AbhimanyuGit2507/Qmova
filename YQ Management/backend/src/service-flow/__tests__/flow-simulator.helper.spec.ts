import { simulateServiceFlow } from '../flow-simulator.helper';

describe('simulateServiceFlow', () => {
  const steps = [
    {
      id: 'in',
      stepOrder: 0,
      name: 'Check-In',
      type: 'CHECK_IN',
      transitions: [],
    },
    {
      id: 'triage',
      stepOrder: 1,
      name: 'Triage',
      type: 'FORM',
      expectedDuration: 5,
      transitions: [
        {
          toStepId: 'fast',
          condition: { field: 'severity', op: 'eq', value: 'high' },
          priority: 10,
        },
        { toStepId: 'standard', isDefault: true, priority: 1 },
      ],
    },
    {
      id: 'fast',
      stepOrder: 2,
      name: 'Urgent Care',
      type: 'SERVICE',
      expectedDuration: 15,
      transitions: [],
    },
    {
      id: 'standard',
      stepOrder: 3,
      name: 'General Desk',
      type: 'SERVICE',
      expectedDuration: 10,
      transitions: [],
    },
    {
      id: 'orphan',
      stepOrder: 4,
      name: 'Orphan Stage',
      type: 'CHECKPOINT',
      expectedDuration: 5,
      transitions: [],
    },
    {
      id: 'out',
      stepOrder: 99,
      name: 'Done',
      type: 'CHECK_OUT',
      transitions: [],
    },
  ];

  it('walks conditional branches and detects unreachable nodes', () => {
    const res = simulateServiceFlow('flow-1', steps, {
      formData: { severity: 'high' },
    });
    expect(res.visitedSteps.map((s) => s.stepId)).toEqual(['triage', 'fast']);
    expect(res.totalExpectedDurationMins).toBe(20);
    expect(res.unreachableStepIds).toContain('orphan');
    expect(res.terminatedBy).toBe('COMPLETED');
  });

  it('flags non-repeatable cycles cleanly', () => {
    const cyclic = [
      {
        id: 'a',
        stepOrder: 1,
        name: 'A',
        type: 'SERVICE',
        isRepeatable: false,
        transitions: [{ toStepId: 'a', isDefault: true }],
      },
    ];
    const res = simulateServiceFlow('flow-cyc', cyclic);
    expect(res.terminatedBy).toBe('CYCLE_GUARD');
    expect(res.nonRepeatableCycles).toEqual(['a']);
  });
});
