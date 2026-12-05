import { ConflictException } from '@nestjs/common';
import { claimSlot } from '../slot-capacity';

const service = {
  id: 's1',
  name: 'Haircut',
  expectedDuration: 30,
  bufferDuration: 0,
  concurrentSlots: 2,
};

function tx(visits: number, appointments: number, googleBusy = 0) {
  return {
    $executeRaw: jest.fn().mockResolvedValue(1),
    visit: { count: jest.fn().mockResolvedValue(visits) },
    appointment: { count: jest.fn().mockResolvedValue(appointments) },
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

  it('rejects a slot that overlaps busy time imported from Google Calendar', async () => {
    const t = tx(0, 0, 1);
    await expect(
      claimSlot(t, { ...service, locationId: 'l1' }, start),
    ).rejects.toThrow(ConflictException);
    const where = t.blockOff.count.mock.calls[0][0].where;
    expect(where).toMatchObject({
      source: 'GOOGLE',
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
    const where = t.appointment.count.mock.calls[0][0].where;
    expect(where.visits).toEqual({ none: {} });
  });
});
