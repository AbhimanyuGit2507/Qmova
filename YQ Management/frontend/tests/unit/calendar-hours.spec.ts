import { test, expect } from '@playwright/test';
import { timelineHourRange } from '../../src/components/calendar/calendar-logic';

const range = (workingSpans: Array<[number, number]>, contentSpans: Array<[number, number]>) =>
  timelineHourRange({ mode: 'operating', workingSpans, contentSpans });

test('without opening hours one booking still leaves a full working day', () => {
  expect(range([], [[9 * 60, 9 * 60 + 30]])).toEqual([8, 18]);
});

test('without opening hours a booking outside the day widens it', () => {
  expect(range([], [[6 * 60, 7 * 60]])).toEqual([6, 18]);
  expect(range([], [[19 * 60, 20 * 60 + 15]])).toEqual([8, 21]);
});

test('configured opening hours still set the grid', () => {
  expect(range([[10 * 60, 14 * 60]], [])).toEqual([10, 14]);
  expect(range([[10 * 60, 14 * 60]], [[9 * 60, 9 * 60 + 30]])).toEqual([9, 14]);
});
