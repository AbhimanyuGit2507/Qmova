import { compareWaiting, WaitingTicket } from '@yq/shared';
import {
  believableMinutes,
  joinWait,
  loadLines,
  placeIn,
  queuePlace,
  typicalMinutes,
  waitFor,
} from '../queue-place';

const at = (hhmm: string) => new Date(`2026-12-24T${hhmm}:00Z`);
const walkIn = (id: string, joined: string, priority = 0) => ({
  id,
  priority,
  createdAt: at(joined),
  waitingStart: at(joined),
  scheduledTime: null,
});
const booking = (id: string, slot: string, arrived: string) => ({
  id,
  priority: 10,
  // Booked long before the day.
  createdAt: new Date('2026-12-01T08:00:00Z'),
  waitingStart: at(arrived),
  scheduledTime: at(slot),
});
const order = (list: (WaitingTicket & { id: string })[]) =>
  [...list].sort(compareWaiting).map((v) => v.id);

beforeAll(() => {
  jest.useFakeTimers({ now: at('11:00') });
});
afterAll(() => {
  jest.useRealTimers();
});

describe('compareWaiting', () => {
  it('lets a booking go first from its booked time, not hours before', () => {
    const waiting = walkIn('walkIn', '09:30');
    expect(order([booking('now', '11:00', '10:50'), waiting])).toEqual([
      'now',
      'walkIn',
    ]);
    expect(order([booking('later', '14:00', '09:00'), waiting])).toEqual([
      'walkIn',
      'later',
    ]);
  });

  it('takes urgent people first, then whoever came first', () => {
    expect(
      order([
        walkIn('late', '10:00'),
        walkIn('early', '09:00'),
        walkIn('urgent', '10:30', 500),
      ]),
    ).toEqual(['urgent', 'early', 'late']);
  });

  it('takes bookings by booked time, not by when they were made or arrived', () => {
    const nine = {
      ...booking('nine', '09:00', '08:55'),
      createdAt: new Date('2026-12-20T08:00:00Z'),
    };
    const two = booking('two', '14:00', '08:00');
    expect(order([two, nine])).toEqual(['nine', 'two']);
  });

  it('gives a late booking the time they walked in', () => {
    const late = booking('late', '09:00', '10:20');
    const onTime = booking('onTime', '10:00', '09:50');
    expect(order([late, onTime])).toEqual(['onTime', 'late']);
  });
});

describe('wait estimate', () => {
  it('is nothing when nobody is ahead', () => {
    expect(waitFor([], [40])).toBe(0);
  });

  it('starts when the person being helped is done', () => {
    expect(waitFor([30], [10])).toBe(40);
  });

  it('shares the line between everyone who is helping', () => {
    expect(waitFor([30, 30], [0, 15])).toBe(30);
    expect(waitFor([30, 30, 30], [0, 15])).toBe(45);
  });

  it('does not count time already run over as time won', () => {
    expect(waitFor([30], [-60])).toBe(30);
  });

  it('is not thrown off by one short or forgotten visit', () => {
    expect(typicalMinutes(120, [6])).toBeGreaterThan(80);
    expect(typicalMinutes(30, [])).toBe(30);
    expect(believableMinutes(900, 30)).toBe(90);
  });
});

describe('queuePlace', () => {
  const now = at('11:00');
  const row = (v: object, extra: object = {}) => ({
    currentState: 'WAITING',
    queueId: 'q1',
    tenantId: 't1',
    locationId: 'l1',
    serviceId: 's1',
    service: { expectedDuration: 20 },
    metadata: null,
    visitSteps: [],
    serviceStart: null,
    ...v,
    ...extra,
  });
  const db = (rows: object[], staff: object[] = []) =>
    ({
      visit: {
        findMany: jest
          .fn()
          .mockResolvedValueOnce(rows)
          .mockResolvedValueOnce([]),
      },
      staff: { findMany: jest.fn().mockResolvedValue(staff) },
    }) as any;

  it('counts urgent people who came later', async () => {
    const me = row(walkIn('me', '09:00'));
    const urgent = row(walkIn('urgent', '10:00', 1000));
    expect(await queuePlace(db([me, urgent]), me as any)).toEqual({
      position: 2,
      waitingAhead: 1,
      waitMinutes: 20,
    });
  });

  it('knows an urgent visit even when the caller did not read how urgent it is', async () => {
    const urgent = row(walkIn('urgent', '10:00', 500));
    const { priority: _unread, ...partial } = walkIn('urgent', '10:00');
    const place = await queuePlace(db([row(walkIn('a', '09:00')), urgent]), {
      ...partial,
      queueId: 'q1',
    });
    expect(place.position).toBe(1);
  });

  it('leaves out people who only pay or collect', async () => {
    const paying = row(walkIn('paying', '08:00'), {
      currentState: 'IN_SERVICE',
      serviceStart: at('08:10'),
      metadata: {
        awaitingPayment: { at: now.toISOString(), amount: 1, currency: 'ZAR' },
      },
    });
    const collecting = row(walkIn('collecting', '08:00'), {
      currentState: 'IN_SERVICE',
      serviceStart: at('08:10'),
      visitSteps: [{ status: 'ACTIVE', templateStep: { type: 'COLLECTION' } }],
    });
    const helped = row(walkIn('helped', '08:00'), {
      currentState: 'IN_SERVICE',
      serviceStart: at('10:55'),
    });
    const waiting = row(walkIn('a', '10:00'));
    const lines = await loadLines(
      db([paying, collecting, helped, waiting]),
      ['q1'],
      now,
    );
    expect(lines.get('q1')!.serving).toEqual([{ minutes: 15, forWhom: '' }]);
    expect(joinWait(lines.get('q1')!)).toBe(35);
    expect(placeIn(lines.get('q1')!, waiting as any).position).toBe(1);
  });

  it('keeps a line for each person who does the next stage', async () => {
    const stage = (who: string, status: string, minutes: number) => ({
      status,
      templateStep: {
        type: 'SERVICE',
        allowedStaffRoles: [who],
        expectedDuration: minutes,
      },
    });
    const seenByNurse = row(walkIn('seen', '09:00'), {
      visitSteps: [stage('Nurse', 'DONE', 5), stage('Doctor', 'QUEUED', 20)],
    });
    const next = row(walkIn('next', '09:10'), {
      visitSteps: [stage('Nurse', 'PENDING', 5), stage('Doctor', 'LOCKED', 20)],
    });
    const last = row(walkIn('last', '09:20'), {
      visitSteps: [stage('Nurse', 'PENDING', 5), stage('Doctor', 'LOCKED', 20)],
    });
    const lines = async (titles: string[]) => {
      const mock = db(
        [seenByNurse, next, last],
        titles.map((title) => ({ title, skills: [], services: [] })),
      );
      return (await loadLines(mock, ['q1'], now)).get('q1')!;
    };

    const both = await lines(['Senior nurse', 'Doctor']);
    expect(placeIn(both, seenByNurse as any).position).toBe(1);
    expect(placeIn(both, next as any).position).toBe(1);
    expect(placeIn(both, last as any)).toEqual({
      position: 2,
      waitingAhead: 1,
      waitMinutes: 5,
    });
    expect(joinWait(both)).toBe(10);
    // A newcomer starts with the nurse, so the doctor does not shorten that.
    expect(both.team).toBe(1);

    // Nobody has these titles, so everyone waits for the same people.
    const oneLine = await lines(['Owner']);
    expect(placeIn(oneLine, last as any).position).toBe(3);
  });

  it('tells someone early for a booking when it is their turn, not who sits there now', async () => {
    const early = row(booking('early', '11:30', '10:55'));
    const walkIns = ['09:00', '09:10', '09:20'].map((t) => row(walkIn(t, t)));
    const place = await queuePlace(db([...walkIns, early]), early as any);
    expect(place).toEqual({ position: 1, waitingAhead: 0, waitMinutes: 30 });
  });

  it('adds the bookings that start before a walk-in is called', async () => {
    const first = row(walkIn('first', '09:00'));
    const me = row(walkIn('me', '09:10'));
    const soon = row(booking('soon', '11:15', '10:00'), {
      currentState: 'SCHEDULED',
      waitingStart: null,
    });
    const early = row(booking('early', '11:40', '10:50'));
    const later = row(booking('later', '15:00', '10:00'), {
      currentState: 'SCHEDULED',
      waitingStart: null,
    });
    const rows = [first, me, soon, early, later];
    // 20 for the first, then the bookings of 11:15 and 11:40.
    expect(await queuePlace(db(rows), me as any)).toEqual({
      position: 2,
      waitingAhead: 1,
      waitMinutes: 60,
    });
    // Whoever is next goes now, before the booking starts.
    expect((await queuePlace(db(rows), first as any)).waitMinutes).toBe(0);
  });

  it('knows how many of the team can help the line', async () => {
    const person = (locationId: string | null, ...services: string[]) => ({
      title: null,
      skills: [],
      locationId,
      services: services.map((id) => ({ id })),
    });
    const teamFor = async (...staff: object[]) =>
      (
        await loadLines(db([row(walkIn('a', '09:00'))], staff), ['q1'], now)
      ).get('q1')!.team;

    // Whoever gives the service, and whoever gives all of them.
    expect(
      await teamFor(person('l1', 's1'), person('l1'), person(null, 's1', 's2')),
    ).toBe(3);
    // Not somebody from another branch, or for other services only.
    expect(await teamFor(person('l2', 's1'), person('l1', 's2'))).toBe(1);
    expect(await teamFor()).toBe(1);
  });

  it('puts a visit without a queue in no line', async () => {
    const findMany = jest.fn();
    expect(
      await queuePlace({ visit: { findMany } } as any, {
        id: 'x',
        queueId: null,
      }),
    ).toEqual({ position: 0, waitingAhead: 0, waitMinutes: 0 });
    expect(findMany).not.toHaveBeenCalled();
  });
});
