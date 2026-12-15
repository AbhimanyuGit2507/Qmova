import test from 'node:test';
import assert from 'node:assert/strict';
import { getPrimaryAction } from '../../src/components/visit-sheet/helpers.ts';

const step = (id: string, status: string, name: string, requiresQrScan = false) => ({
  id,
  status,
  name,
  templateStep: { requiresQrScan },
});

test('waiting walk-in without stages starts in one click', () => {
  const a = getPrimaryAction({ id: 'v', currentState: 'WAITING', createdAt: new Date().toISOString() });
  assert.equal(a.kind, 'start');
  assert.equal(a.needsScan, false);
});

test('a stage that asks for a QR scan opens the scan dialog', () => {
  const a = getPrimaryAction({
    id: 'v',
    currentState: 'WAITING',
    createdAt: new Date().toISOString(),
    visitSteps: [step('s1', 'PENDING', 'Check-in', true), step('s2', 'PENDING', 'Doctor')],
  });
  assert.equal(a.kind, 'start');
  assert.equal(a.needsScan, true);
});

test('in service with a next stage advances the current one', () => {
  const a = getPrimaryAction({
    id: 'v',
    currentState: 'IN_SERVICE',
    visitSteps: [step('s1', 'ACTIVE', 'Triage'), step('s2', 'PENDING', 'Doctor')],
  });
  assert.equal(a.kind, 'advance');
  assert.equal(a.stepId, 's1');
  assert.equal(a.label, 'Next: Doctor');
});

test('last stage completes; closed visits have no action', () => {
  assert.equal(getPrimaryAction({ id: 'v', currentState: 'IN_SERVICE' }).kind, 'complete');
  assert.equal(getPrimaryAction({ id: 'v', currentState: 'COMPLETED' }).kind, 'none');
  assert.equal(getPrimaryAction({ id: 'a', _type: 'Appointment', currentState: 'SCHEDULED' }).kind, 'none');
});
