import { GoogleCalendarOutboundService } from '../google-calendar-outbound.service';
import { EventEmitter2 } from '@nestjs/event-emitter';
import {
  AppointmentCreatedEvent,
  DomainEvents,
} from '../../../../events/domain-events';
import { GOOGLE_JOB_OPTS, OUTBOUND_JOB } from '../google-calendar.constants';
import {
  QMOVA_ORIGIN_KEY,
  eventIdForAppointment,
} from '../google-calendar.mapper';
import { isPermanentGoogleError } from '../google-calendar-errors';
import {
  FakeGoogleCalendarClient,
  apiError,
  fakeFactory,
} from './fake-google-calendar';

const APPT_ID = 'aaaaaaaa-1111-2222-3333-444444444444';
const STABLE_ID = eventIdForAppointment(APPT_ID);

function makeAppt(over: any = {}) {
  return {
    id: APPT_ID,
    tenantId: 't1',
    locationId: 'l1',
    status: 'SCHEDULED',
    scheduledStart: new Date('2027-01-10T09:00:00Z'),
    scheduledEnd: new Date('2027-01-10T09:30:00Z'),
    customerNotes: null,
    googleEventId: null,
    googleEventCalendarId: null,
    customer: { name: 'Thandi' },
    service: { name: 'Consultation' },
    staff: null,
    location: {
      id: 'l1',
      name: 'Main',
      timezone: 'UTC',
      googleIntegrationId: 'i1',
      googleCalendarId: 'cal-1',
    },
    ...over,
  };
}

function setup(appt: any, location: any = appt?.location) {
  const prisma: any = {
    appointment: {
      findUnique: jest.fn().mockResolvedValue(appt),
      updateMany: jest.fn().mockResolvedValue({ count: 1 }),
    },
    location: { findUnique: jest.fn().mockResolvedValue(location) },
  };
  const client = new FakeGoogleCalendarClient();
  const queue: any = { add: jest.fn().mockResolvedValue(undefined) };
  const service = new GoogleCalendarOutboundService(
    prisma,
    fakeFactory(client),
    queue,
  );
  // Same wiring @nestjs/event-emitter performs for the @OnEvent handlers.
  const bus = new EventEmitter2();
  bus.on(DomainEvents.AppointmentCreated, (e) => service.onCreated(e));
  return { service, prisma, client, bus, queue };
}

const job = (over: any = {}) => ({
  type: 'updated' as const,
  tenantId: 't1',
  appointmentId: APPT_ID,
  locationId: 'l1',
  ...over,
});

describe('GoogleCalendarOutboundService', () => {
  describe('queueing (never blocks the booking)', () => {
    const created = () =>
      new AppointmentCreatedEvent('t1', APPT_ID, 'l1', {} as any);

    it('listens for appointment events and queues a retried job', async () => {
      const { bus, queue } = setup(null);
      bus.emit(DomainEvents.AppointmentCreated, created());
      await new Promise((r) => setImmediate(r));
      expect(queue.add).toHaveBeenCalledWith(
        OUTBOUND_JOB,
        expect.objectContaining({ type: 'created', appointmentId: APPT_ID }),
        GOOGLE_JOB_OPTS,
      );
      expect(GOOGLE_JOB_OPTS.attempts).toBeGreaterThan(1);
    });

    it('a failing queue does not throw into the booking path', async () => {
      const { bus, queue } = setup(null);
      queue.add.mockRejectedValue(new Error('redis down'));
      expect(() =>
        bus.emit(DomainEvents.AppointmentCreated, created()),
      ).not.toThrow();
      await new Promise((r) => setImmediate(r));
    });

    it('skips appointments without a location', async () => {
      const { service, queue } = setup(null);
      await service.onDeleted({
        tenantId: 't1',
        appointmentId: APPT_ID,
        locationId: null,
      });
      expect(queue.add).not.toHaveBeenCalled();
    });
  });

  describe('create / update', () => {
    it('inserts with the deterministic id and origin marker, then stores the link', async () => {
      const { service, client, prisma } = setup(makeAppt());
      await service.process(job({ type: 'created' }));

      expect(client.inserted).toHaveLength(1);
      expect(client.inserted[0].calendarId).toBe('cal-1');
      expect(client.inserted[0].event.id).toBe(STABLE_ID);
      expect(
        client.inserted[0].event.extendedProperties?.private?.[
          QMOVA_ORIGIN_KEY
        ],
      ).toBeDefined();
      expect(prisma.appointment.updateMany).toHaveBeenCalledWith({
        where: { id: APPT_ID },
        data: { googleEventId: STABLE_ID, googleEventCalendarId: 'cal-1' },
      });
    });

    it('is idempotent: a retry hitting 409 falls through to an update, no duplicate', async () => {
      const { service, client } = setup(makeAppt());
      client.insertError = apiError(409, 'identifier already exists');
      await service.process(job({ type: 'created' }));
      expect(client.updated).toHaveLength(1);
      expect(client.updated[0].eventId).toBe(STABLE_ID);
    });

    it('updates the linked event and skips the database write when nothing changed', async () => {
      const { service, client, prisma } = setup(
        makeAppt({ googleEventId: STABLE_ID, googleEventCalendarId: 'cal-1' }),
      );
      await service.process(job());
      expect(client.inserted).toHaveLength(0);
      expect(client.updated[0].eventId).toBe(STABLE_ID);
      expect(prisma.appointment.updateMany).not.toHaveBeenCalled();
    });

    it('recreates under the stable id when a legacy linked event is gone (404)', async () => {
      const { service, client, prisma } = setup(
        makeAppt({
          googleEventId: 'legacyrandom',
          googleEventCalendarId: 'cal-1',
        }),
      );
      client.updateError = apiError(404);
      await service.process(job());
      expect(client.inserted[0].event.id).toBe(STABLE_ID);
      expect(prisma.appointment.updateMany).toHaveBeenCalledWith({
        where: { id: APPT_ID },
        data: { googleEventId: STABLE_ID, googleEventCalendarId: 'cal-1' },
      });
    });

    it('moves the event when the location switches calendar', async () => {
      const { service, client } = setup(
        makeAppt({
          googleEventId: STABLE_ID,
          googleEventCalendarId: 'old-cal',
        }),
      );
      await service.process(job());
      expect(client.deleted).toEqual([
        { calendarId: 'old-cal', eventId: STABLE_ID },
      ]);
      expect(client.inserted[0].calendarId).toBe('cal-1');
    });

    it('uses the primary calendar when the location has none selected', async () => {
      const appt = makeAppt();
      appt.location.googleCalendarId = null;
      const { service, client } = setup(appt);
      await service.process(job());
      expect(client.inserted[0].calendarId).toBe('primary');
    });

    it('does nothing when the location has no Google connection', async () => {
      const appt = makeAppt();
      appt.location.googleIntegrationId = null;
      const { service, client } = setup(appt);
      await service.process(job());
      expect(client.inserted).toHaveLength(0);
    });

    it('removes a just-created event if the appointment was deleted mid-push', async () => {
      const { service, client, prisma } = setup(makeAppt());
      prisma.appointment.updateMany.mockResolvedValue({ count: 0 });
      await service.process(job({ type: 'created' }));
      expect(client.deleted).toEqual([
        { calendarId: 'cal-1', eventId: STABLE_ID },
      ]);
    });

    it('propagates transient failures so the queue retries', async () => {
      const { service, client } = setup(makeAppt());
      client.insertError = apiError(503);
      await expect(service.process(job())).rejects.toThrow('status 503');
    });
  });

  describe('cancel / delete', () => {
    it('deletes the event of a cancelled appointment and clears the link', async () => {
      const { service, client, prisma } = setup(
        makeAppt({
          status: 'CANCELLED',
          googleEventId: STABLE_ID,
          googleEventCalendarId: 'cal-1',
        }),
      );
      await service.process(job());
      expect(client.deleted).toEqual([
        { calendarId: 'cal-1', eventId: STABLE_ID },
      ]);
      expect(prisma.appointment.updateMany).toHaveBeenCalledWith({
        where: { id: APPT_ID },
        data: { googleEventId: null, googleEventCalendarId: null },
      });
    });

    it('treats an already-deleted event (404/410) as success', async () => {
      const { service, client } = setup(
        makeAppt({
          status: 'CANCELLED',
          googleEventId: STABLE_ID,
          googleEventCalendarId: 'cal-1',
        }),
      );
      client.deleteError = apiError(410);
      await expect(service.process(job())).resolves.toBeUndefined();
    });

    it('does not call Google for a cancelled appointment that never synced', async () => {
      const { service, client } = setup(makeAppt({ status: 'CANCELLED' }));
      await service.process(job());
      expect(client.deleted).toHaveLength(0);
      expect(client.inserted).toHaveLength(0);
    });

    it('cleans up after a hard delete using the link carried in the job', async () => {
      const { service, client } = setup(null, {
        id: 'l1',
        googleIntegrationId: 'i1',
        googleCalendarId: 'cal-1',
      });
      await service.process(
        job({
          type: 'deleted',
          googleEventId: 'legacyrandom',
          googleEventCalendarId: 'cal-9',
        }),
      );
      expect(client.deleted).toEqual([
        { calendarId: 'cal-9', eventId: 'legacyrandom' },
      ]);
    });

    it('ignores a job whose tenant does not match the appointment', async () => {
      const { service, client } = setup(makeAppt());
      await service.process(job({ tenantId: 'other' }));
      expect(client.inserted).toHaveLength(0);
    });
  });

  describe('retry classification', () => {
    it('does not retry permanent failures', () => {
      expect(isPermanentGoogleError(apiError(400))).toBe(true);
      expect(isPermanentGoogleError(apiError(403, 'Forbidden'))).toBe(true);
      expect(
        isPermanentGoogleError(
          new Error('Google token expired and could not be refreshed.'),
        ),
      ).toBe(true);
    });
    it('retries rate limits and server errors', () => {
      expect(isPermanentGoogleError(apiError(403, 'Rate Limit Exceeded'))).toBe(
        false,
      );
      expect(isPermanentGoogleError(apiError(429))).toBe(false);
      expect(isPermanentGoogleError(apiError(503))).toBe(false);
      expect(isPermanentGoogleError(new Error('socket hang up'))).toBe(false);
    });
  });
});
