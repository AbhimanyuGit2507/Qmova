import { BadRequestException } from '@nestjs/common';
import { planStepSave } from '../save-steps.plan';

const saved = [
  { id: 'in', type: 'CHECK_IN' },
  { id: 'a', type: 'SERVICE' },
  { id: 'b', type: 'FORM' },
  { id: 'out', type: 'CHECK_OUT' },
];
const step = (ref: string, extra: Record<string, unknown> = {}) =>
  ({ ref, name: ref, ...extra }) as any;

describe('planStepSave', () => {
  it('reorders saved stages, creates new ones and deletes the rest', () => {
    const plan = planStepSave(saved, {
      steps: [
        step('in', { id: 'in', type: 'CHECK_IN' }),
        step('b', { id: 'b' }),
        step('tmp-1', { type: 'WAITING_PERIOD' }),
      ],
      transitions: [],
    });
    expect(plan.steps.map((s) => [s.ref, s.stepOrder])).toEqual([
      ['in', 0],
      ['b', 1],
      ['tmp-1', 2],
    ]);
    expect(plan.steps[2].id).toBeUndefined();
    // 'a' was dropped; the Completed stage is never deleted
    expect(plan.deleteIds).toEqual(['a']);
    expect(plan.intermediateBefore).toBe(2);
    expect(plan.intermediateAfter).toBe(2);
  });

  it('only lets wording change on the Completed stage', () => {
    const plan = planStepSave(saved, {
      steps: [
        step('out', {
          id: 'out',
          name: 'All done',
          requiresQrScan: true,
          type: 'CHECK_OUT',
        }),
      ],
      transitions: [],
    });
    expect(plan.steps[0].isCheckOut).toBe(true);
    expect(plan.steps[0].data).toEqual({ name: 'All done' });
  });

  it('resolves branches to temp refs and to the unlisted Completed stage', () => {
    const plan = planStepSave(saved, {
      steps: [step('a', { id: 'a' }), step('tmp-x'), step('tmp-y')],
      transitions: [
        { from: 'a', to: 'tmp-x', condition: { outcome: 'yes' } },
        { from: 'a', to: 'tmp-y', isDefault: true },
        { from: 'tmp-x', to: 'out' },
      ],
    });
    expect(plan.transitions.map((t) => [t.from, t.to, t.priority])).toEqual([
      ['a', 'tmp-x', 0],
      ['a', 'tmp-y', 1],
      ['tmp-x', 'out', 0],
    ]);
  });

  it.each([
    [
      'a saved id from another flow',
      { steps: [step('z', { id: 'foreign' })], transitions: [] },
    ],
    [
      'a connection leaving the flow',
      {
        steps: [step('a', { id: 'a' })],
        transitions: [{ from: 'a', to: 'elsewhere' }],
      },
    ],
    ['a duplicate ref', { steps: [step('x'), step('x')], transitions: [] }],
    [
      'a second Completed stage',
      { steps: [step('x', { type: 'CHECK_OUT' })], transitions: [] },
    ],
    [
      'a new PAYMENT stage',
      { steps: [step('x', { type: 'PAYMENT' })], transitions: [] },
    ],
    [
      'two check-in stages',
      {
        steps: [
          step('x', { type: 'CHECK_IN' }),
          step('y', { type: 'CHECK_IN' }),
        ],
        transitions: [],
      },
    ],
    [
      'two default connections from one stage',
      {
        steps: [step('x'), step('y'), step('z')],
        transitions: [
          { from: 'x', to: 'y', isDefault: true },
          { from: 'x', to: 'z', isDefault: true },
        ],
      },
    ],
  ])('rejects %s', (_label, dto) => {
    expect(() => planStepSave(saved, dto as any)).toThrow(BadRequestException);
  });
});
