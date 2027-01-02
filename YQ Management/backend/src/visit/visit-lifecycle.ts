import { ConflictException } from '@nestjs/common';
import type { Prisma, VisitState } from '@prisma/client';

/**
 * One place that says which visit state changes are allowed.
 *
 * Staff actions (check in, start, skip, cancel, no-show, transfer, complete)
 * all check here first, and write with the state they read in the WHERE
 * clause, so two people acting at once cannot both win.
 */

/** A visit in one of these states is finished; staff actions cannot reopen it. */
export const FINAL_STATES: VisitState[] = [
  'COMPLETED',
  'CANCELLED',
  'ABANDONED',
];

const ALL: VisitState[] = [
  'CREATED',
  'SCHEDULED',
  'CHECKED_IN',
  'WAITING',
  'CALLED',
  'ASSIGNED',
  'IN_SERVICE',
  'COMPLETED',
  'CANCELLED',
  'NO_SHOW',
  'MISSED',
  'ON_HOLD',
  'ABANDONED',
  'TRANSFERRED',
  'PENDING_PAYMENT',
];

/**
 * Visits whose stages may move by the clock: the customer is here, or comes
 * back for a later stage. Not one that is over, and not a booking whose day
 * is still to come.
 */
export const UNDER_WAY = {
  currentState: {
    notIn: [
      'CREATED',
      'SCHEDULED',
      'PENDING_PAYMENT',
      'COMPLETED',
      'CANCELLED',
      'NO_SHOW',
      'MISSED',
      'ABANDONED',
    ],
  },
} satisfies Prisma.VisitWhereInput;

const except = (...states: VisitState[]) =>
  ALL.filter((s) => !states.includes(s));

/** Target state -> states it may be reached from. */
const ALLOWED_FROM: Partial<Record<VisitState, VisitState[]>> = {
  // A customer who was skipped or marked no-show can still turn up late.
  CHECKED_IN: except('CHECKED_IN', 'IN_SERVICE', ...FINAL_STATES),
  // Staff may start serving anyone still open, including pay-at-counter.
  IN_SERVICE: except('IN_SERVICE', 'NO_SHOW', ...FINAL_STATES),
  COMPLETED: except('NO_SHOW', 'MISSED', ...FINAL_STATES),
  // Skip ("missed"): only someone who is waiting to be served.
  MISSED: except(
    'IN_SERVICE',
    'MISSED',
    'NO_SHOW',
    'PENDING_PAYMENT',
    ...FINAL_STATES,
  ),
  NO_SHOW: except('IN_SERVICE', 'NO_SHOW', ...FINAL_STATES),
  CANCELLED: except('MISSED', ...FINAL_STATES),
  // Transfer to another queue puts the visit back to waiting.
  WAITING: except(...FINAL_STATES),
};

export function allowedFrom(to: VisitState): VisitState[] {
  return ALLOWED_FROM[to] ?? except(...FINAL_STATES);
}

export function canTransition(from: VisitState, to: VisitState): boolean {
  return allowedFrom(to).includes(from);
}

const LABEL: Partial<Record<VisitState, string>> = {
  CHECKED_IN: 'check in',
  IN_SERVICE: 'start serving',
  COMPLETED: 'complete',
  MISSED: 'skip',
  NO_SHOW: 'mark as no-show',
  CANCELLED: 'cancel',
  WAITING: 'move',
};

/** Throws a 409 with a readable message when the change is not allowed. */
export function assertTransition(from: VisitState, to: VisitState): void {
  if (canTransition(from, to)) return;
  const verb = LABEL[to] ?? `change to ${to.toLowerCase()}`;
  throw new ConflictException(
    `Cannot ${verb} a visit that is ${from.toLowerCase().replace(/_/g, ' ')}.`,
  );
}
