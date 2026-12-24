import { BookingVisitService } from '../booking-visit.service';

const booking = {
  id: 'a1',
  tenantId: 't1',
  customerId: 'c1',
  locationId: 'l1',
  serviceId: 's1',
  staffId: 'ayanda',
  resourceId: null,
  scheduledStart: new Date('2026-12-29T08:00:00Z'),
  customerNotes: 'Short back',
  accompanyingGuests: 1,
  formData: { age: 34, seriesId: 'x' },
};

function build(lines: { id: string; status: string }[]) {
  const steps = { instantiateStepsForVisit: jest.fn() };
  const redis = { client: { incr: jest.fn().mockResolvedValue(7) } };
  const tx: any = {
    queue: { findMany: jest.fn().mockResolvedValue(lines) },
    customer: {
      findUnique: jest.fn().mockResolvedValue({ name: 'Palesa', phone: '+27' }),
    },
    location: { findMany: jest.fn().mockResolvedValue([{ id: 'l1' }]) },
    visit: {
      findMany: jest.fn().mockResolvedValue([]),
      create: jest.fn(({ data }) => ({ id: 'v1', ...data })),
      findFirst: jest.fn().mockResolvedValue({ id: 'v1' }),
      update: jest.fn(),
      count: jest.fn().mockResolvedValue(0),
    },
    visitStep: { deleteMany: jest.fn() },
    outboxEvent: { create: jest.fn() },
    ticketCounter: { upsert: jest.fn().mockResolvedValue({ value: 7 }) },
    $queryRaw: jest.fn().mockResolvedValue([{ value: 7 }]),
  };
  return {
    tx,
    steps,
    service: new BookingVisitService(redis as never, steps as never),
  };
}

describe('the visit behind a booking the team makes', () => {
  it('carries what the team filled in and announces itself', async () => {
    const { service, tx, steps } = build([
      { id: 'paused', status: 'PAUSED' },
      { id: 'open', status: 'ACTIVE' },
    ]);
    expect(await service.open(tx, booking)).toBe(true);
    expect(tx.visit.create.mock.calls[0][0].data).toMatchObject({
      appointmentId: 'a1',
      queueId: 'open',
      assignedStaffId: 'ayanda',
      currentState: 'SCHEDULED',
      scheduledTime: booking.scheduledStart,
      notes: 'Short back',
      accompanyingGuests: 1,
      metadata: { customerName: 'Palesa', phone: '+27', age: 34 },
    });
    expect(steps.instantiateStepsForVisit).toHaveBeenCalledTimes(1);
    expect(tx.outboxEvent.create.mock.calls[0][0].data.type).toBe(
      'VISIT_CREATED',
    );
  });

  it('takes the line that was chosen, and none when there is none', async () => {
    const two = build([
      { id: 'one', status: 'ACTIVE' },
      { id: 'two', status: 'ACTIVE' },
    ]);
    await two.service.open(two.tx, booking, { queueId: 'two' });
    expect(two.tx.visit.create.mock.calls[0][0].data.queueId).toBe('two');

    const none = build([]);
    expect(await none.service.open(none.tx, booking)).toBe(false);
    expect(none.tx.visit.create).not.toHaveBeenCalled();
  });

  it('follows a change without touching anything else', async () => {
    const { service, tx, steps } = build([{ id: 'open', status: 'ACTIVE' }]);
    const later = new Date('2026-12-30T10:00:00Z');
    await service.follow(tx, booking, { ...booking, scheduledStart: later });
    expect(tx.visit.update).toHaveBeenCalledWith({
      where: { id: 'v1' },
      data: { scheduledTime: later },
    });
    expect(steps.instantiateStepsForVisit).not.toHaveBeenCalled();

    tx.visit.update.mockClear();
    await service.follow(tx, booking, { ...booking });
    expect(tx.visit.update).not.toHaveBeenCalled();
  });

  it('starts over with the stages of another service', async () => {
    const { service, tx, steps } = build([{ id: 'open', status: 'ACTIVE' }]);
    await service.follow(tx, booking, { ...booking, serviceId: 's2' });
    expect(tx.visit.update.mock.calls[0][0].data).toMatchObject({
      serviceId: 's2',
      queueId: 'open',
    });
    expect(tx.visitStep.deleteMany).toHaveBeenCalled();
    expect(steps.instantiateStepsForVisit.mock.calls[0][2]).toBe('s2');
  });
});
