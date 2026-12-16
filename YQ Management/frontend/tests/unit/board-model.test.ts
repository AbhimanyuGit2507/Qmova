import test from 'node:test';
import assert from 'node:assert/strict';
import {
  bookingsWithoutVisit,
  openingColumnId,
  flowColumnOf,
  groupByFlow,
  groupByStage,
  hasStagePipeline,
  stageColumnOf,
  stageColumnsFromFlow,
  stageProgressLabel,
} from '../../src/components/live-board/board-model.ts';

const now = new Date().toISOString();
const later = new Date(Date.now() + 3_600_000).toISOString();

test('visits land in the four flow columns', () => {
  assert.equal(flowColumnOf({ currentState: 'SCHEDULED', scheduledTime: later, createdAt: now }), 'booked');
  assert.equal(flowColumnOf({ currentState: 'WAITING', createdAt: now }), 'waiting');
  assert.equal(flowColumnOf({ currentState: 'CHECKED_IN', createdAt: now, checkInTime: now }), 'waiting');
  assert.equal(flowColumnOf({ currentState: 'IN_SERVICE', createdAt: now }), 'inService');
  assert.equal(flowColumnOf({ currentState: 'COMPLETED' }), 'done');
  assert.equal(flowColumnOf({ currentState: 'CANCELLED' }), null);
});

test('desk bookings without a visit row show as Booked; linked or cancelled ones do not', () => {
  const appts = [
    { id: 'a1', status: 'CONFIRMED', scheduledStart: later },
    { id: 'a2', status: 'CONFIRMED', scheduledStart: later },
    { id: 'a3', status: 'CANCELLED', scheduledStart: later },
  ];
  const extra = bookingsWithoutVisit(appts, [{ id: 'v', appointmentId: 'a2' }]);
  assert.deepEqual(extra.map((a) => a.id), ['a1']);
  assert.equal(flowColumnOf(extra[0]), 'booked');
});

test('waiting sorts by priority, then arrival; search and service filters apply', () => {
  const items = [
    { id: '1', currentState: 'WAITING', createdAt: '2026-01-01T09:00:00Z', serviceId: 's1', customer: { name: 'Ann' } },
    { id: '2', currentState: 'WAITING', createdAt: '2026-01-01T09:05:00Z', serviceId: 's1', priority: 100, customer: { name: 'Bob' } },
    { id: '3', currentState: 'WAITING', createdAt: '2026-01-01T08:00:00Z', serviceId: 's2', customer: { name: 'Cy' } },
  ];
  assert.deepEqual(groupByFlow(items).waiting.map((v) => v.id), ['2', '3', '1']);
  assert.deepEqual(groupByFlow(items, { serviceId: 's1' }).waiting.map((v) => v.id), ['2', '1']);
  assert.deepEqual(groupByFlow(items, { search: 'cy' }).waiting.map((v) => v.id), ['3']);
});

test('stage view places a visit on its current stage', () => {
  const flow = { steps: [{ id: 't2', name: 'Doctor', stepOrder: 2 }, { id: 't1', name: 'Triage', stepOrder: 1 }] };
  const cols = stageColumnsFromFlow(flow);
  assert.deepEqual(cols.map((c) => c.name), ['Triage', 'Doctor']);
  assert.equal(hasStagePipeline(flow), true);
  assert.equal(hasStagePipeline({ steps: [{ id: 'x' }] }), false);

  const atDoctor = {
    currentState: 'IN_SERVICE',
    visitSteps: [
      { id: 's1', templateStepId: 't1', status: 'DONE', stepOrder: 1 },
      { id: 's2', templateStepId: 't2', status: 'ACTIVE', stepOrder: 2 },
    ],
  };
  const fresh = {
    currentState: 'WAITING',
    createdAt: now,
    visitSteps: [{ id: 's1', templateStepId: 't1', status: 'PENDING', stepOrder: 1 }],
  };
  assert.equal(stageColumnOf(atDoctor, cols), 't2');
  assert.equal(stageColumnOf(fresh, cols), 't1');
  assert.equal(stageColumnOf({ currentState: 'COMPLETED' }, cols), 'done');
  const grouped = groupByStage([atDoctor, fresh], cols);
  assert.equal(grouped.t1.length, 1);
  assert.equal(grouped.t2.length, 1);
  assert.equal(stageProgressLabel(atDoctor), '2/2');
});

test('a phone opens on waiting, else the first column with someone in it', () => {
  const col = (id: string, n: number) => ({ id, items: Array(n).fill({}) });
  assert.equal(openingColumnId([col('booked', 2), col('waiting', 1)]), 'waiting');
  assert.equal(openingColumnId([col('booked', 0), col('waiting', 0), col('inService', 1)]), 'inService');
  assert.equal(openingColumnId([col('booked', 0)]), undefined);
});
