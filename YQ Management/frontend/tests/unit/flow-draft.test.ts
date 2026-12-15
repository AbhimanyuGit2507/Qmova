import test from 'node:test';
import assert from 'node:assert/strict';
import {
  addStep,
  draftFromFlow,
  isFlowDirty,
  moveStep,
  removeStep,
  setTransitions,
  toSavePayload,
} from '../../src/components/offering/flow-draft.ts';

const saved = draftFromFlow({
  steps: [
    { id: 'out', name: 'Completed', type: 'CHECK_OUT', stepOrder: 9, isSystem: true },
    { id: 'b', name: 'Doctor', type: 'SERVICE', stepOrder: 2, requiresQrScan: true },
    { id: 'a', name: 'Triage', type: 'SERVICE', stepOrder: 1, transitions: [{ toStepId: 'b', label: 'Next' }] },
    { id: 'in', name: 'Check-in', type: 'CHECK_IN', stepOrder: 0 },
  ] as never,
});

test('loads in visit order with check-in first and Completed last', () => {
  assert.deepEqual(saved.map((s) => s.id), ['in', 'a', 'b', 'out']);
});

test('unchanged flow is clean and sends only names for saved stages', () => {
  assert.equal(isFlowDirty(saved, saved), false);
  const body = toSavePayload(saved, '2026-12-15T10:00:00.000Z');
  assert.deepEqual(body.steps[2], { ref: 'b', id: 'b', name: 'Doctor' });
  assert.deepEqual(body.transitions, [{ from: 'a', to: 'b', condition: null, label: 'Next', isDefault: false, priority: 0 }]);
  assert.equal(body.expectedUpdatedAt, '2026-12-15T10:00:00.000Z');
});

test('new stages go before Completed and keep only accepted fields', () => {
  const next = addStep(saved, { name: 'Pharmacy', type: 'COLLECTION', requiresQrScan: true }, 'tmp-1');
  assert.deepEqual(next.map((s) => s.id), ['in', 'a', 'b', 'tmp-1', 'out']);
  const body = toSavePayload(next);
  assert.deepEqual(body.steps[3], { name: 'Pharmacy', type: 'COLLECTION', requiresQrScan: true, ref: 'tmp-1' });
  assert.equal(isFlowDirty(next, saved), true);
});

test('reorder never moves check-in or Completed', () => {
  assert.deepEqual(moveStep(saved, 'b', -1).map((s) => s.id), ['in', 'b', 'a', 'out']);
  assert.deepEqual(moveStep(saved, 'a', -1).map((s) => s.id), ['in', 'a', 'b', 'out']);
  assert.deepEqual(moveStep(saved, 'b', 1).map((s) => s.id), ['in', 'a', 'b', 'out']);
});

test('removing a stage drops connections into it; Completed stays', () => {
  const next = removeStep(saved, 'b');
  assert.deepEqual(next.map((s) => s.id), ['in', 'a', 'out']);
  assert.deepEqual(next[1].transitions, []);
  assert.deepEqual(removeStep(saved, 'out').map((s) => s.id), ['in', 'a', 'b', 'out']);
});

test('branches to a temp stage are sent by ref', () => {
  let next = addStep(saved, { name: 'Fast lane' }, 'tmp-x');
  next = setTransitions(next, 'a', [
    { toStepId: 'b', isDefault: true },
    { toStepId: 'tmp-x', condition: { outcome: 'fast' }, label: 'Fast' },
  ]);
  const body = toSavePayload(next);
  assert.deepEqual(body.transitions.map((t) => [t.from, t.to, t.isDefault, t.priority]), [
    ['a', 'b', true, 0],
    ['a', 'tmp-x', false, 1],
  ]);
});
