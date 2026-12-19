import { evaluateTransitionCondition } from '../transition-condition.helper';

describe('evaluateTransitionCondition', () => {
  it('evaluates legacy outcome equality', () => {
    expect(
      evaluateTransitionCondition(
        { outcome: 'APPROVED' },
        { outcome: 'APPROVED' },
      ),
    ).toBe(true);
    expect(
      evaluateTransitionCondition(
        { outcome: 'APPROVED' },
        { outcome: 'REJECTED' },
      ),
    ).toBe(false);
  });

  it('evaluates nested form/metadata predicates and tags', () => {
    const cond = {
      all: [
        { tag: 'VIP' },
        { field: 'patient.age', op: 'gt', value: 60 },
        { field: 'visitType', op: 'in', value: ['URGENT', 'PRIORITY'] },
      ],
    };

    expect(
      evaluateTransitionCondition(cond, {
        tags: ['VIP', 'CARDIOLOGY'],
        formData: { patient: { age: 67 }, visitType: 'URGENT' },
      }),
    ).toBe(true);

    expect(
      evaluateTransitionCondition(cond, {
        tags: ['STANDARD'],
        formData: { patient: { age: 67 }, visitType: 'URGENT' },
      }),
    ).toBe(false);
  });

  it('evaluates any combinator and paymentStatus', () => {
    const cond = {
      any: [
        { paymentStatus: 'SUCCEEDED' },
        { field: 'waiverApproved', op: 'eq', value: true },
      ],
    };
    expect(
      evaluateTransitionCondition(cond, {
        paymentStatus: 'PENDING',
        metadata: { waiverApproved: true },
      }),
    ).toBe(true);
    expect(
      evaluateTransitionCondition(cond, {
        paymentStatus: 'PENDING',
        metadata: { waiverApproved: false },
      }),
    ).toBe(false);
  });
});
