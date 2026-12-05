import { ConflictException } from '@nestjs/common';
import { claimSlot } from '../slot-capacity';

const service = {
  id: 's1',
  name: 'Haircut',
  expectedDuration: 30,
  bufferDuration: 0,
  concurrentSlots: 2,
};

function tx(visits: number, appointments: number) {
  return {
    $executeRaw: jest.fn().mockResolvedValue(1),
    visit: { count: jest.fn().mockResolvedValue(visits) },
    appointment: { count: jest.fn().mockResolvedValue(appointments) },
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

  it('only counts appointments not yet turned into visits', async () => {
    const t = tx(0, 0);
    await claimSlot(t, service, start);
    const where = t.appointment.count.mock.calls[0][0].where;
    expect(where.visits).toEqual({ none: {} });
  });
});
