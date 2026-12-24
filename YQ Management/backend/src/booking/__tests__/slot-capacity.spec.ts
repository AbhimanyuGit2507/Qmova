import { ConflictException } from '@nestjs/common';
import { claimSlot } from '../slot-capacity';

const service = {
  id: 's1',
  name: 'Haircut',
  expectedDuration: 30,
  bufferDuration: 0,
  concurrentSlots: 2,
};

const at = (time: string) => new Date(`2026-12-10T${time}:00Z`);
const visitAt = (time: string, mins = 30, bufferDuration = 0) => ({
  scheduledTime: at(time),
  service: { expectedDuration: mins, bufferDuration },
  appointment: null as null | { scheduledStart: Date; scheduledEnd: Date },
});
const appointmentAt = (from: string, to: string) => ({
  scheduledStart: at(from),
  scheduledEnd: at(to),
  service,
});

function tx(
  visits: number | object[],
  appointments: number,
  googleBusy = 0,
  staffVisits: object[] = [],
) {
  const list =
    typeof visits === 'number'
      ? Array.from({ length: visits }, () => visitAt('09:00'))
      : visits;
  return {
    $executeRaw: jest.fn().mockResolvedValue(1),
    visit: {
      findMany: jest.fn(({ where }: { where: { serviceId?: string } }) =>
        Promise.resolve(where.serviceId ? list : staffVisits),
      ),
    },
    appointment: {
      findMany: jest
        .fn()
        .mockResolvedValue(
          Array.from({ length: appointments }, () =>
            appointmentAt('09:00', '09:30'),
          ),
        ),
    },
    blockOff: { count: jest.fn().mockResolvedValue(googleBusy) },
  } as any;
}

describe('claimSlot', () => {
  const start = new Date('2026-12-10T09:00:00Z');

  it('allows a booking while under capacity', async () => {
    const t = tx(1, 0);
    await expect(claimSlot(t, service, start)).resolves.toBeUndefined();
    expect(t.$executeRaw).toHaveBeenCalled(); // service row locked
  });

  it('counts staff appointments and visits together', async () => {
    await expect(claimSlot(tx(1, 1), service, start)).rejects.toThrow(
      ConflictException,
    );
  });

  it('rejects a slot that overlaps a location-wide block-off (Google or manual)', async () => {
    const t = tx(0, 0, 1);
    await expect(
      claimSlot(t, { ...service, locationId: 'l1' }, start),
    ).rejects.toThrow(ConflictException);
    const where = t.blockOff.count.mock.calls[0][0].where;
    expect(where).toMatchObject({
      locationId: 'l1',
      queueId: null,
    });
    expect(where.startTime.lt.getTime()).toBe(start.getTime() + 30 * 60_000);
    expect(where.endTime.gt.getTime()).toBe(start.getTime());
  });

  it('uses the booking location over the service location and skips the check without one', async () => {
    const t = tx(0, 0, 0);
    await claimSlot(t, { ...service, locationId: 'svc-loc' }, start, {
      locationId: 'booking-loc',
    });
    expect(t.blockOff.count.mock.calls[0][0].where.locationId).toBe(
      'booking-loc',
    );

    const t2 = tx(0, 0, 5);
    await expect(claimSlot(t2, service, start)).resolves.toBeUndefined();
    expect(t2.blockOff.count).not.toHaveBeenCalled();
  });

  it('only counts appointments not yet turned into visits', async () => {
    const t = tx(0, 0);
    await claimSlot(t, service, start);
    const where = t.appointment.findMany.mock.calls[0][0].where;
    expect(where.visits).toEqual({ none: {} });
  });

  describe('counts a booking for as long as it really takes', () => {
    const cut = { ...service, expectedDuration: 15, concurrentSlots: 1 };
    const wants = (t: unknown, time: string, staffId?: string) =>
      claimSlot(t as never, cut, at(time), { staffId });

    it('a person who does a two-hour colour takes no cut in between', async () => {
      const colour = visitAt('08:00', 120, 10);
      const busy = tx([], 0, 0, [colour]);
      await expect(wants(busy, '09:30', 'stylist')).rejects.toThrow('provider');
      // Cleaning up is part of it.
      await expect(wants(busy, '10:00', 'stylist')).rejects.toThrow('provider');
      await expect(wants(busy, '10:10', 'stylist')).resolves.toBeUndefined();
      await expect(wants(busy, '09:30')).resolves.toBeUndefined();
    });

    it('a booking the desk made longer keeps its whole time', async () => {
      const longer = {
        ...visitAt('09:00', 15),
        appointment: { scheduledStart: at('09:00'), scheduledEnd: at('10:00') },
      };
      await expect(wants(tx([longer], 0), '09:45')).rejects.toThrow('Haircut');
      await expect(wants(tx([longer], 0), '10:00')).resolves.toBeUndefined();
    });
  });
});
