import { test, expect } from '@playwright/test';
import { aheadOfMe, demoReducer, inRoom, initialDemo, myTicket, nextStep, waiting, type DemoAction } from '../../src/lib/demo-queue';

const run = (...actions: DemoAction[]) => actions.reduce(demoReducer, initialDemo);
const join: DemoAction = { type: 'join', name: ' Lerato ', service: 'Consultation' };
const call: DemoAction = { type: 'callNext' };

test('a visitor joins behind the people already waiting', () => {
  const s = run(join);
  expect(myTicket(s)).toMatchObject({ number: 'A-104', name: 'Lerato', status: 'waiting' });
  expect(aheadOfMe(s)).toBe(2);
});

test('joining twice keeps one ticket', () => {
  expect(run(join, join).tickets).toHaveLength(4);
});

test('calling next finishes the current visit and calls the first in line', () => {
  const s = run(join, call);
  expect(inRoom(s)?.number).toBe('A-102');
  expect(s.tickets[0].status).toBe('done');
  expect(aheadOfMe(s)).toBe(1);
});

test('a walk-in goes behind the visitor and gets the next number', () => {
  const s = run(join, { type: 'walkIn' });
  expect(waiting(s).map((t) => t.number)).toEqual(['A-102', 'A-103', 'A-104', 'A-105']);
  expect(aheadOfMe(s)).toBe(2);
});

test('the visitor is called, seen, finished and can then rate the visit', () => {
  const early = run(join, { type: 'rate', rating: 5 });
  expect(early.rating).toBeNull();
  const s = run(join, call, call, call);
  expect(myTicket(s)?.status).toBe('called');
  const done = [{ type: 'start' }, { type: 'finish' }, { type: 'rate', rating: 4 }].reduce((a, b) => demoReducer(a, b as DemoAction), s);
  expect(myTicket(done)?.status).toBe('done');
  expect(done.rating).toBe(4);
});

test('calling with nobody waiting leaves the room as it is', () => {
  const s = run(call, call);
  expect(demoReducer(s, call)).toBe(s);
});

test('the guide points at the screen to use next', () => {
  expect(nextStep(initialDemo).screen).toBe('phone');
  expect(nextStep(run(join)).screen).toBe('desk');
  expect(nextStep(run(join, call, call, call)).text).toContain('A-104');
  expect(run(join, { type: 'reset' })).toEqual(initialDemo);
});
