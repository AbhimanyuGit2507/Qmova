import { ConflictException } from '@nestjs/common';
import { assertTransition, canTransition } from '../visit-lifecycle';

describe('visit lifecycle', () => {
  it('lets a waiting visit be served, skipped, cancelled and completed', () => {
    expect(canTransition('WAITING', 'IN_SERVICE')).toBe(true);
    expect(canTransition('WAITING', 'MISSED')).toBe(true);
    expect(canTransition('WAITING', 'CANCELLED')).toBe(true);
    expect(canTransition('IN_SERVICE', 'COMPLETED')).toBe(true);
  });

  it('never reopens a finished visit', () => {
    for (const to of [
      'CHECKED_IN',
      'IN_SERVICE',
      'MISSED',
      'NO_SHOW',
      'CANCELLED',
      'WAITING',
    ] as const) {
      expect(canTransition('COMPLETED', to)).toBe(false);
      expect(canTransition('CANCELLED', to)).toBe(false);
    }
  });

  it('does not skip or no-show someone being served', () => {
    expect(canTransition('IN_SERVICE', 'MISSED')).toBe(false);
    expect(canTransition('IN_SERVICE', 'NO_SHOW')).toBe(false);
  });

  it('lets a late customer check in after a skip', () => {
    expect(canTransition('MISSED', 'CHECKED_IN')).toBe(true);
  });

  it('throws a readable 409', () => {
    expect(() => assertTransition('COMPLETED', 'MISSED')).toThrow(
      ConflictException,
    );
    expect(() => assertTransition('COMPLETED', 'MISSED')).toThrow(
      'Cannot skip a visit that is completed.',
    );
  });
});
