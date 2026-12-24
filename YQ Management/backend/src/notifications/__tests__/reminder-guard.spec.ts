import { Prisma } from '@prisma/client';
import { ReminderGuardService } from '../reminder-guard.service';
import { NotificationOrchestratorService } from '../notification-orchestrator.service';

const HOUR = 3600_000;
const NOW = new Date('2027-01-11T06:00:00.000Z').getTime();

function build(
  hoursAhead: number,
  options: { bookedHoursAhead?: number; quiet?: boolean; sends?: boolean } = {},
) {
  const booking = {
    appointmentId: 'appt-1',
    scheduledTime: new Date(NOW + hoursAhead * HOUR),
    createdAt: new Date(
      NOW + (hoursAhead - (options.bookedHoursAhead ?? 100)) * HOUR,
    ),
    location: { timezone: 'Africa/Johannesburg' },
  };
  const claims = new Map<string, { sent: boolean; attempts: number }>();
  type Key = { entityId: string; reminderType: string; scheduledFor: Date };
  const key = (k: Key) =>
    `${k.entityId}|${k.reminderType}|${k.scheduledFor.toISOString()}`;
  const prisma = {
    visit: { findFirst: jest.fn().mockResolvedValue(booking) },
    appointment: { findFirst: jest.fn().mockResolvedValue(null) },
    tenant: { findUnique: jest.fn().mockResolvedValue({ name: 'Acme' }) },
    notificationLog: { create: jest.fn() },
    $executeRaw: jest.fn().mockResolvedValue(0),
    reminderDispatch: {
      create: jest.fn(({ data }: { data: Key }) => {
        if (claims.has(key(data)))
          return Promise.reject(
            new Prisma.PrismaClientKnownRequestError('dup', {
              code: 'P2002',
              clientVersion: 'x',
            }),
          );
        claims.set(key(data), { sent: true, attempts: 1 });
        return Promise.resolve({});
      }),
      updateMany: jest.fn(
        ({ where, data }: { where: Key & { sent?: boolean }; data: any }) => {
          const row = claims.get(key(where));
          if (!row) return Promise.resolve({ count: 0 });
          if (where.sent === false && (row.sent || row.attempts >= 3))
            return Promise.resolve({ count: 0 });
          row.sent = data.sent;
          if (data.attempts) row.attempts += 1;
          return Promise.resolve({ count: 1 });
        },
      ),
    },
  };
  const send = jest.fn().mockResolvedValue({
    success: options.sends ?? true,
    provider: 'META_CLOUD',
  });
  const orchestrator = new NotificationOrchestratorService(
    prisma as never,
    { sendPushToTicket: jest.fn().mockResolvedValue({ sent: 0 }) } as never,
    {} as never,
    { send, sendSms: jest.fn() } as never,
    {
      resolvePolicy: jest.fn().mockResolvedValue({
        channelsEnabled: { webPush: true, email: true, whatsapp: true },
        waterfallRules: {},
        quietHours: options.quiet
          ? { enabled: true, startLocalTime: '07:00', endLocalTime: '09:00' }
          : { enabled: false },
      }),
    } as never,
    new ReminderGuardService(prisma as never),
  );
  const remind = (
    event: 'APPOINTMENT_REMINDER_24H' | 'APPOINTMENT_REMINDER_2H',
  ) =>
    orchestrator.dispatch('t1', event, {
      id: 'visit-1',
      customerName: 'Ann',
      customerPhone: '+27821234567',
      // The branch's own time comes from the booking, not from the caller.
      scheduledTime: new Date(0),
    });
  return { remind, send, booking, claims };
}

describe('booking reminders', () => {
  beforeEach(() => jest.useFakeTimers().setSystemTime(NOW));
  afterEach(() => jest.useRealTimers());

  it('sends one 24-hour reminder however often the jobs run', async () => {
    const t = build(24);
    await Promise.all([
      t.remind('APPOINTMENT_REMINDER_24H'),
      t.remind('APPOINTMENT_REMINDER_24H'),
    ]);
    jest.setSystemTime(NOW + HOUR);
    await t.remind('APPOINTMENT_REMINDER_24H');
    expect(t.send).toHaveBeenCalledTimes(1);
  });

  it('states the time of the booking on the clock of the branch', async () => {
    const t = build(24);
    await t.remind('APPOINTMENT_REMINDER_24H');
    const { body, templateParameters } = t.send.mock.calls[0][0];
    // 06:00 UTC is 08:00 in Johannesburg.
    expect(body).toContain('Tue 12 Jan at 08:00');
    expect(templateParameters.date_time).toContain('08:00');
  });

  it.each([
    ['APPOINTMENT_REMINDER_24H', 5],
    ['APPOINTMENT_REMINDER_24H', 26],
    ['APPOINTMENT_REMINDER_2H', 2.5],
    ['APPOINTMENT_REMINDER_2H', 0.25],
  ] as const)(
    'skips %s when the booking is %s hours away',
    async (event, h) => {
      const t = build(h);
      await t.remind(event);
      expect(t.send).not.toHaveBeenCalled();
    },
  );

  it('does not remind someone who has only just booked', async () => {
    const t = build(20, { bookedHoursAhead: 21 });
    await t.remind('APPOINTMENT_REMINDER_24H');
    expect(t.send).not.toHaveBeenCalled();
  });

  it('reminds again after the booking moves to a new time', async () => {
    const t = build(24);
    await t.remind('APPOINTMENT_REMINDER_24H');
    t.booking.scheduledTime = new Date(NOW + 23 * HOUR);
    await t.remind('APPOINTMENT_REMINDER_24H');
    expect(t.send).toHaveBeenCalledTimes(2);
  });

  it('waits for quiet hours to end instead of losing the reminder', async () => {
    const t = build(24, { quiet: true });
    await t.remind('APPOINTMENT_REMINDER_24H');
    expect(t.send).not.toHaveBeenCalled();
    jest.setSystemTime(NOW + HOUR); // 09:00 at the branch
    await t.remind('APPOINTMENT_REMINDER_24H');
    expect(t.send).toHaveBeenCalledTimes(1);
  });

  it('tries at most three times when nothing can be delivered', async () => {
    const t = build(24, { sends: false });
    for (let i = 0; i < 6; i++) await t.remind('APPOINTMENT_REMINDER_24H');
    expect(t.send).toHaveBeenCalledTimes(3);
  });
});
