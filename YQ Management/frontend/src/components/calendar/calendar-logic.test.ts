// Run: node --test src/components/calendar/calendar-logic.test.ts
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  snapMinutes,
  normalizeSnap,
  packOverlaps,
  detectConflict,
  workingRangesForDay,
  closedRanges,
  visibleHourRange,
  type CalItem,
  type CalBlock,
// @ts-expect-error node:test loads the .ts file directly
} from './calendar-logic.ts';

const H = 3600000;
const item = (id: string, s: number, e: number, extra: Partial<CalItem> = {}): CalItem => ({
  id,
  start: s * H,
  end: e * H,
  staffId: 'a',
  resourceId: null,
  status: 'CONFIRMED',
  ...extra,
});

test('snapMinutes rounds to step', () => {
  assert.equal(snapMinutes(7, 15), 0);
  assert.equal(snapMinutes(8, 15), 15);
  assert.equal(snapMinutes(52, 10), 50);
  assert.equal(snapMinutes(3, 5), 5);
  assert.equal(snapMinutes(20, 0), 15);
  assert.equal(normalizeSnap('10'), 10);
  assert.equal(normalizeSnap(7), 15);
});

test('packOverlaps clusters overlapping items only', () => {
  const m = packOverlaps([item('a', 9, 10), item('b', 9.5, 10.5), item('c', 11, 12)]);
  assert.deepEqual(m.get('a'), { col: 0, cols: 2 });
  assert.deepEqual(m.get('b'), { col: 1, cols: 2 });
  assert.deepEqual(m.get('c'), { col: 0, cols: 1 });
});

test('packOverlaps reuses freed columns', () => {
  const m = packOverlaps([item('a', 9, 12), item('b', 9, 10), item('c', 10, 11)]);
  assert.equal(m.get('b')!.col, 1);
  assert.equal(m.get('c')!.col, 1);
  assert.equal(m.get('a')!.cols, 2);
});

test('detectConflict: same provider overlap, different provider ok, cancelled ignored', () => {
  const others = [item('x', 9, 10)];
  assert.equal(detectConflict(item('n', 9.5, 10.5), others, [])?.kind, 'overlap');
  assert.equal(detectConflict(item('n', 9.5, 10.5, { staffId: 'b' }), others, []), null);
  assert.equal(detectConflict(item('n', 10, 11), others, []), null); // touching edges
  assert.equal(detectConflict(item('n', 9.5, 10.5), [item('x', 9, 10, { status: 'CANCELLED' })], []), null);
  assert.equal(detectConflict(item('x', 9, 10), others, []), null); // itself
});

test('detectConflict: resource overlap', () => {
  const others = [item('x', 9, 10, { staffId: null, resourceId: 'r1' })];
  const c = item('n', 9, 10, { staffId: null, resourceId: 'r1' });
  assert.equal(detectConflict(c, others, [])?.kind, 'overlap');
});

test('detectConflict: block-offs by location, queue and lane', () => {
  const block = (extra: Partial<CalBlock>): CalBlock => ({
    id: 'b',
    start: 12 * H,
    end: 13 * H,
    kind: 'blockoff',
    reason: 'Lunch',
    ...extra,
  });
  const c = item('n', 12.5, 13.5, { locationId: 'L1', queueIds: ['q1'] });
  assert.equal(detectConflict(c, [], [block({})])?.kind, 'blockoff');
  assert.equal(detectConflict(c, [], [block({ locationId: 'L2' })]), null);
  assert.equal(detectConflict(c, [], [block({ queueId: 'q2' })]), null);
  assert.equal(detectConflict(c, [], [block({ queueId: 'q1' })])?.kind, 'blockoff');
  assert.equal(detectConflict(c, [], [block({ staffId: 'z', kind: 'blocked-appointment' })]), null);
});

test('workingRangesForDay handles both shapes and unknown', () => {
  assert.equal(workingRangesForDay(null, 1), null);
  assert.equal(workingRangesForDay({}, 1), null);
  assert.deepEqual(workingRangesForDay({ monday: [{ start: '09:00', end: '13:00' }, { start: '14:00', end: '17:00' }] }, 1), [
    [540, 780],
    [840, 1020],
  ]);
  assert.deepEqual(workingRangesForDay({ sunday: [] }, 0), []);
  assert.deepEqual(
    workingRangesForDay({ tuesday: { start: '09:00', end: '17:00', breaks: [{ start: '12:00', end: '13:00' }] } }, 2),
    [
      [540, 720],
      [780, 1020],
    ],
  );
  assert.deepEqual(workingRangesForDay({ friday: { isClosed: true } }, 5), []);
});

test('closedRanges is the complement', () => {
  assert.deepEqual(closedRanges([[540, 1020]]), [
    [0, 540],
    [1020, 1440],
  ]);
  assert.deepEqual(closedRanges([]), [[0, 1440]]);
  assert.deepEqual(closedRanges(null), []);
});

test('visibleHourRange widens to content', () => {
  assert.deepEqual(visibleHourRange([]), [7, 19]);
  assert.deepEqual(visibleHourRange([[5 * 60, 22 * 60]]), [4, 23]);
});
