import { test, expect } from '@playwright/test';
import { scheduleDayStats } from '../../src/lib/schedule-stats';

test('a booking with a linked visit counts once', () => {
  const stats = scheduleDayStats({
    appointments: [{ status: 'IN_PROGRESS' }, { status: 'PENDING_VERIFICATION' }],
    visits: [
      { appointmentId: 'a1', currentState: 'IN_SERVICE' },
      { appointmentId: 'a2', currentState: 'SCHEDULED' },
      { currentState: 'IN_SERVICE' },
    ],
  });
  expect(stats).toEqual({ booked: 2, walkins: 1, inProgress: 2, completed: 0 });
});
