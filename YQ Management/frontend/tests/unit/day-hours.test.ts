import assert from 'node:assert/strict';
import test from 'node:test';
import { southAfricanHolidays } from '@yq/shared';
import { closesNextDay, openBlocks, readDay, suggestBreak } from '../../src/lib/day-hours.ts';

test('breaks split the day, join when they overlap and stay inside it', () => {
  const blocks = openBlocks({
    open: '09:00',
    close: '17:00',
    breaks: [
      { start: '08:00', end: '10:00' },
      { start: '12:00', end: '13:00' },
      { start: '12:30', end: '13:30' },
      { start: '18:00', end: '19:00' },
    ],
  });
  assert.deepEqual(blocks, [
    { start: '10:00', end: '12:00' },
    { start: '13:30', end: '17:00' },
  ]);
  assert.deepEqual(readDay(blocks), {
    open: '10:00',
    close: '17:00',
    breaks: [{ start: '12:00', end: '13:30' }],
  });
  assert.equal(readDay([]), null);
});

test('a night that ends after midnight keeps its hours and its break', () => {
  const night = { open: '18:00', close: '02:00', breaks: [{ start: '00:15', end: '00:45' }] };
  assert.equal(closesNextDay(night), true);
  const blocks = openBlocks(night);
  assert.deepEqual(blocks, [
    { start: '18:00', end: '00:15' },
    { start: '00:45', end: '02:00' },
  ]);
  assert.deepEqual(readDay(blocks), night);
});

test('a new break is lunch, or the middle of a day without lunch', () => {
  assert.deepEqual(suggestBreak({ open: '09:00', close: '17:00', breaks: [] }), { start: '12:00', end: '13:00' });
  assert.deepEqual(suggestBreak({ open: '13:00', close: '18:00', breaks: [] }), { start: '15:30', end: '16:00' });
  assert.equal(suggestBreak({ open: '09:00', close: '09:30', breaks: [] }), null);
});

test('South African holidays move to Monday when they fall on a Sunday', () => {
  const dates = (y: number) => southAfricanHolidays(y).map((h) => h.date);
  assert.equal(dates(2026).length, 13);
  for (const d of ['2026-04-03', '2026-04-06', '2026-08-10', '2026-12-25']) assert.ok(dates(2026).includes(d), d);
  assert.ok(dates(2025).includes('2025-04-28'));
});
