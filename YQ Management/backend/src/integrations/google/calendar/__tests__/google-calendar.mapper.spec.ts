import {
  QMOVA_APPOINTMENT_ID_KEY,
  QMOVA_ORIGIN_KEY,
  appointmentToEvent,
  eventIdForAppointment,
  eventToBlockOff,
  isBusyEvent,
  isQmovaOriginated,
  shouldRemoveFromCalendar,
} from '../google-calendar.mapper';

describe('google-calendar.mapper', () => {
  describe('eventIdForAppointment', () => {
    it('is deterministic and a valid Google event id (base32hex, 5-1024 chars)', () => {
      const id = '3f2a9c1e-7b4d-4e8a-9d10-5c6b7a8e9f00';
      const eventId = eventIdForAppointment(id);
      expect(eventId).toBe(eventIdForAppointment(id));
      expect(eventId).toMatch(/^[a-v0-9]{5,1024}$/);
      expect(eventId).not.toBe(eventIdForAppointment('another-id-123'));
    });

    it('pads very short ids to the Google minimum length', () => {
      expect(eventIdForAppointment('a')).toMatch(/^[a-v0-9]{5,}$/);
    });
  });

  describe('appointmentToEvent', () => {
    const appt = {
      id: 'appt-1',
      status: 'SCHEDULED',
      scheduledStart: new Date('2027-01-10T09:00:00Z'),
      scheduledEnd: new Date('2027-01-10T09:30:00Z'),
      customerNotes: 'Bring forms',
      customer: { name: 'Thandi' },
      service: { name: 'Consultation' },
      staff: { name: 'Dr Naidoo' },
      location: { name: 'Main', timezone: 'Africa/Johannesburg' },
    };

    it('maps times and timezone and stamps the Qmova origin marker', () => {
      const event = appointmentToEvent(appt);
      expect(event.summary).toBe('Appointment for Thandi');
      expect(event.start).toEqual({
        dateTime: '2027-01-10T09:00:00.000Z',
        timeZone: 'Africa/Johannesburg',
      });
      expect(event.end?.dateTime).toBe('2027-01-10T09:30:00.000Z');
      expect(event.transparency).toBe('opaque');
      expect(event.status).toBe('confirmed');
      expect(
        event.extendedProperties?.private?.[QMOVA_ORIGIN_KEY],
      ).toBeDefined();
      expect(
        event.extendedProperties?.private?.[QMOVA_APPOINTMENT_ID_KEY],
      ).toBe('appt-1');
      expect(event.description).toContain('Service: Consultation');
      expect(event.description).toContain('Notes: Bring forms');
    });

    it('marks unapproved appointments tentative and never leaks contact details', () => {
      const event = appointmentToEvent({
        ...appt,
        status: 'PENDING_APPROVAL',
        customer: { name: 'Thandi', phone: '+27111', email: 'x@y.z' } as any,
      });
      expect(event.status).toBe('tentative');
      expect(JSON.stringify(event)).not.toContain('+27111');
      expect(JSON.stringify(event)).not.toContain('x@y.z');
    });
  });

  describe('shouldRemoveFromCalendar', () => {
    it.each([
      'CANCELLED',
      'NO_SHOW',
      'MISSED',
      'REJECTED',
      'BLOCKED',
      'RESCHEDULED',
    ])('removes %s', (s) => expect(shouldRemoveFromCalendar(s)).toBe(true));
    it.each(['SCHEDULED', 'CONFIRMED', 'CHECKED_IN', 'PENDING_APPROVAL'])(
      'keeps %s',
      (s) => expect(shouldRemoveFromCalendar(s)).toBe(false),
    );
  });

  describe('loop prevention marker', () => {
    it('recognises events Qmova wrote', () => {
      expect(
        isQmovaOriginated({
          id: 'e',
          extendedProperties: {
            private: { [QMOVA_ORIGIN_KEY]: 'appointment' },
          },
        }),
      ).toBe(true);
    });

    it('does not flag foreign events', () => {
      expect(isQmovaOriginated({ id: 'e' })).toBe(false);
      expect(
        isQmovaOriginated({
          id: 'e',
          extendedProperties: { private: { other: '1' } },
        }),
      ).toBe(false);
      expect(
        isQmovaOriginated({
          id: 'e',
          extendedProperties: { shared: { [QMOVA_ORIGIN_KEY]: '1' } },
        }),
      ).toBe(false);
    });
  });

  describe('busy detection and block-off mapping', () => {
    const timed = {
      id: 'g1',
      status: 'confirmed',
      start: { dateTime: '2027-01-10T10:00:00+02:00' },
      end: { dateTime: '2027-01-10T11:00:00+02:00' },
    };

    it('maps a timed busy event and does not copy the private title', () => {
      const b = eventToBlockOff(
        { ...timed, summary: 'Therapy with J' },
        'Africa/Johannesburg',
      );
      expect(b?.externalId).toBe('g1');
      expect(b?.startTime.toISOString()).toBe('2027-01-10T08:00:00.000Z');
      expect(b?.endTime.toISOString()).toBe('2027-01-10T09:00:00.000Z');
      expect(b?.reason).not.toContain('Therapy');
    });

    it('treats all-day events as midnight to midnight in the location timezone', () => {
      const b = eventToBlockOff(
        {
          id: 'ad',
          start: { date: '2027-01-11' },
          end: { date: '2027-01-12' },
        },
        'Africa/Johannesburg',
      );
      expect(b?.startTime.toISOString()).toBe('2027-01-10T22:00:00.000Z');
      expect(b?.endTime.toISOString()).toBe('2027-01-11T22:00:00.000Z');
    });

    it('ignores cancelled, free (transparent) and declined events', () => {
      expect(isBusyEvent({ ...timed, status: 'cancelled' })).toBe(false);
      expect(isBusyEvent({ ...timed, transparency: 'transparent' })).toBe(
        false,
      );
      expect(
        isBusyEvent({
          ...timed,
          attendees: [{ self: true, responseStatus: 'declined' }],
        }),
      ).toBe(false);
      expect(
        isBusyEvent({
          ...timed,
          attendees: [{ self: true, responseStatus: 'accepted' }],
        }),
      ).toBe(true);
      expect(
        eventToBlockOff({ ...timed, transparency: 'transparent' }),
      ).toBeNull();
    });

    it('rejects events with missing or inverted times', () => {
      expect(eventToBlockOff({ id: 'x' })).toBeNull();
      expect(
        eventToBlockOff({
          id: 'x',
          start: { dateTime: '2027-01-10T11:00:00Z' },
          end: { dateTime: '2027-01-10T10:00:00Z' },
        }),
      ).toBeNull();
    });
  });
});
