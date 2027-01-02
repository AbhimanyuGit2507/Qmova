import { closeVisit, giveUpOnPayment, reopenBooking } from '../close-visit';

/** One visit with its booking and stages, which really change when written to. */
function world(state = 'WAITING') {
  const visit: any = {
    id: 'v1',
    tenantId: 't1',
    queueId: 'q1',
    appointmentId: 'a1',
    currentState: state,
  };
  const booking: any = { id: 'a1', status: 'SCHEDULED' };
  const steps: any[] = [
    { id: 's1', status: 'DONE' },
    { id: 's2', status: 'ACTIVE' },
    { id: 's3', status: 'PENDING' },
  ];
  const payments: any[] = [
    { id: 'p1', status: 'PENDING' },
    { id: 'p2', status: 'SUCCEEDED' },
  ];
  const matches = (row: any, where: any) =>
    Object.entries(where).every(([key, want]: [string, any]) => {
      if (key === 'visitId') return true;
      if (want?.in) return want.in.includes(row[key]);
      if (want?.notIn) return !want.notIn.includes(row[key]);
      return row[key] === want;
    });
  const table = (rows: any[]) => ({
    updateMany: jest.fn(({ where, data }: any) => {
      const hit = rows.filter((r) => matches(r, where));
      hit.forEach((r) => Object.assign(r, data));
      return Promise.resolve({ count: hit.length });
    }),
  });
  const events: any[] = [];
  const tx: any = {
    visit: table([visit]),
    appointment: table([booking]),
    visitStep: table(steps),
    bookingPayment: table(payments),
    outboxEvent: {
      create: jest.fn(({ data }: any) => Promise.resolve(events.push(data))),
    },
  };
  return { tx, visit, booking, steps, payments, events };
}
const stages = (w: ReturnType<typeof world>) => w.steps.map((s) => s.status);

describe('how a visit ends', () => {
  it('ends the visit, its booking and its stages together', async () => {
    const w = world();
    expect(await closeVisit(w.tx, { ...w.visit }, 'CANCELLED')).toBe(true);
    expect(w.visit).toMatchObject({
      currentState: 'CANCELLED',
      currentStepId: null,
      completedAt: expect.any(Date),
    });
    expect(w.booking.status).toBe('CANCELLED');
    expect(stages(w)).toEqual(['DONE', 'SKIPPED', 'SKIPPED']);
    expect(w.events).toEqual([
      {
        type: 'VISIT_CANCELLED',
        payload: { visitId: 'v1', queueId: 'q1', tenantId: 't1' },
      },
    ]);
  });

  it('writes nothing when somebody else was first', async () => {
    const w = world();
    const read = { ...w.visit };
    w.visit.currentState = 'IN_SERVICE';
    expect(await closeVisit(w.tx, read, 'NO_SHOW')).toBe(false);
    expect(w.booking.status).toBe('SCHEDULED');
    expect(w.events).toEqual([]);
  });

  it('never changes how a visit ended', async () => {
    for (const state of ['COMPLETED', 'CANCELLED']) {
      const w = world(state);
      expect(await closeVisit(w.tx, w.visit, 'NO_SHOW')).toBe(false);
      expect(w.visit.currentState).toBe(state);
    }
  });

  it('counts the stage under way as done when the visit is complete', async () => {
    const w = world('IN_SERVICE');
    await closeVisit(w.tx, { ...w.visit }, 'COMPLETED', { stageNote: 'Early' });
    expect(stages(w)).toEqual(['DONE', 'DONE', 'SKIPPED']);
    expect(w.steps[2].staffNotes).toBe('Early');
  });

  it('keeps the stages of someone who may still come', async () => {
    const w = world();
    await closeVisit(w.tx, { ...w.visit }, 'NO_SHOW');
    expect(w.booking.status).toBe('NO_SHOW');
    expect(stages(w)).toEqual(['DONE', 'ACTIVE', 'PENDING']);

    await reopenBooking(w.tx, 'a1');
    expect(w.booking.status).toBe('CHECKED_IN');
  });

  it('reopens no booking that was cancelled', async () => {
    const w = world();
    w.booking.status = 'CANCELLED';
    await reopenBooking(w.tx, 'a1');
    expect(w.booking.status).toBe('CANCELLED');
  });

  it('leaves a booking that was never paid for without a fee', async () => {
    const w = world();
    w.booking.status = 'REJECTED';
    await closeVisit(w.tx, { ...w.visit }, 'CANCELLED');
    expect(w.booking.status).toBe('REJECTED');
  });

  it('gives the place back when nobody paid, and keeps the stages for a late payment', async () => {
    const w = world('PENDING_PAYMENT');
    w.booking.status = 'PENDING_VERIFICATION';
    expect(await giveUpOnPayment(w.tx, { ...w.visit })).toBe(true);
    expect(w.booking.status).toBe('CANCELLED');
    expect(stages(w)).toEqual(['DONE', 'ACTIVE', 'PENDING']);
    expect(w.payments.map((p) => p.status)).toEqual(['CANCELLED', 'SUCCEEDED']);
    // Nobody is told about a booking that was never theirs.
    expect(w.events[0].type).toBe('VISIT_UPDATED');
  });

  it('keeps a booking that was paid for in the meantime', async () => {
    const w = world('PENDING_PAYMENT');
    const read = { ...w.visit };
    w.visit.currentState = 'SCHEDULED';
    expect(await giveUpOnPayment(w.tx, read)).toBe(false);
    expect(w.payments[0].status).toBe('PENDING');
  });
});
