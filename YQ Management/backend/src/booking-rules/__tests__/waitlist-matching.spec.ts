import {
  computeOfferExpiry,
  entryMatchesSlot,
  FreedSlot,
  selectBestWaitlistEntry,
  WaitlistCandidate,
} from '../waitlist-matching';

const now = new Date('2026-03-10T08:00:00Z');
const slot: FreedSlot = {
  serviceId: 'svc',
  locationId: 'loc',
  staffId: 'staff1',
  start: new Date('2026-03-10T14:00:00Z'),
  end: new Date('2026-03-10T14:30:00Z'),
  cancelledCustomerId: 'cancelled-cust',
};

let n = 0;
const entry = (over: Partial<WaitlistCandidate> = {}): WaitlistCandidate => ({
  id: `e${++n}`,
  customerId: `c${n}`,
  serviceId: 'svc',
  locationId: 'loc',
  status: 'WAITING',
  createdAt: new Date(`2026-03-0${(n % 8) + 1}T08:00:00Z`),
  ...over,
});

describe('entryMatchesSlot', () => {
  it('matches the same service and location with an open window', () => {
    expect(entryMatchesSlot(entry(), slot, { now })).toBe(true);
  });

  it('rejects another service or location', () => {
    expect(entryMatchesSlot(entry({ serviceId: 'x' }), slot, { now })).toBe(
      false,
    );
    expect(entryMatchesSlot(entry({ locationId: 'x' }), slot, { now })).toBe(
      false,
    );
  });

  it('rejects entries that are not waiting or whose customer is blocked', () => {
    expect(entryMatchesSlot(entry({ status: 'OFFERED' }), slot, { now })).toBe(
      false,
    );
    expect(
      entryMatchesSlot(entry({ customerBlocked: true }), slot, { now }),
    ).toBe(false);
  });

  it('never offers the slot back to the customer who cancelled it', () => {
    expect(
      entryMatchesSlot(entry({ customerId: 'cancelled-cust' }), slot, { now }),
    ).toBe(false);
  });

  it('rejects an entry that already had an offer for this slot', () => {
    const e = entry();
    expect(
      entryMatchesSlot(e, slot, {
        now,
        alreadyOfferedEntryIds: new Set([e.id]),
      }),
    ).toBe(false);
  });

  describe('lead time', () => {
    it('rejects a slot that starts too soon', () => {
      const soon = {
        ...slot,
        start: new Date(now.getTime() + 29 * 60_000),
        end: new Date(now.getTime() + 59 * 60_000),
      };
      expect(entryMatchesSlot(entry(), soon, { now })).toBe(false);
    });

    it('accepts a slot exactly at the minimum lead', () => {
      const ok = {
        ...slot,
        start: new Date(now.getTime() + 30 * 60_000),
        end: new Date(now.getTime() + 60 * 60_000),
      };
      expect(entryMatchesSlot(entry(), ok, { now })).toBe(true);
    });

    it('rejects a slot in the past', () => {
      const past = {
        ...slot,
        start: new Date('2026-03-10T07:00:00Z'),
        end: new Date('2026-03-10T07:30:00Z'),
      };
      expect(entryMatchesSlot(entry(), past, { now })).toBe(false);
    });
  });

  describe('preferred window', () => {
    it('accepts a slot fully inside the window', () => {
      const e = entry({
        windowStart: new Date('2026-03-10T14:00:00Z'),
        windowEnd: new Date('2026-03-10T14:30:00Z'),
      });
      expect(entryMatchesSlot(e, slot, { now })).toBe(true);
    });

    it('rejects a slot that starts before the window', () => {
      const e = entry({ windowStart: new Date('2026-03-10T14:01:00Z') });
      expect(entryMatchesSlot(e, slot, { now })).toBe(false);
    });

    it('rejects a slot that ends after the window', () => {
      const e = entry({ windowEnd: new Date('2026-03-10T14:29:00Z') });
      expect(entryMatchesSlot(e, slot, { now })).toBe(false);
    });

    it('supports an open-ended window on either side', () => {
      expect(
        entryMatchesSlot(
          entry({ windowStart: new Date('2026-03-10T09:00:00Z') }),
          slot,
          { now },
        ),
      ).toBe(true);
      expect(
        entryMatchesSlot(
          entry({ windowEnd: new Date('2026-03-12T09:00:00Z') }),
          slot,
          { now },
        ),
      ).toBe(true);
    });
  });

  describe('staff preference', () => {
    it('matches when the staff member is the same', () => {
      expect(
        entryMatchesSlot(entry({ staffId: 'staff1' }), slot, { now }),
      ).toBe(true);
    });

    it('rejects a different staff member', () => {
      expect(
        entryMatchesSlot(entry({ staffId: 'staff2' }), slot, { now }),
      ).toBe(false);
    });

    it('rejects a staff-specific entry when the slot has no staff', () => {
      expect(
        entryMatchesSlot(
          entry({ staffId: 'staff1' }),
          { ...slot, staffId: null },
          { now },
        ),
      ).toBe(false);
    });

    it('lets an entry without a preference take any staff slot', () => {
      expect(entryMatchesSlot(entry({ staffId: null }), slot, { now })).toBe(
        true,
      );
    });
  });
});

describe('selectBestWaitlistEntry', () => {
  it('returns null when nothing fits', () => {
    expect(selectBestWaitlistEntry(slot, [], { now })).toBeNull();
    expect(
      selectBestWaitlistEntry(slot, [entry({ serviceId: 'x' })], { now }),
    ).toBeNull();
  });

  it('picks the entry that has waited longest', () => {
    const late = entry({
      id: 'late',
      createdAt: new Date('2026-03-09T10:00:00Z'),
    });
    const early = entry({
      id: 'early',
      createdAt: new Date('2026-03-01T10:00:00Z'),
    });
    const wrongService = entry({
      id: 'older-but-wrong',
      serviceId: 'x',
      createdAt: new Date('2026-02-01T10:00:00Z'),
    });
    expect(
      selectBestWaitlistEntry(slot, [late, wrongService, early], { now })?.id,
    ).toBe('early');
  });

  it('breaks ties deterministically by id', () => {
    const at = new Date('2026-03-01T10:00:00Z');
    const b = entry({ id: 'b', createdAt: at });
    const a = entry({ id: 'a', createdAt: at });
    expect(selectBestWaitlistEntry(slot, [b, a], { now })?.id).toBe('a');
  });

  it('skips entries that were already offered this slot and takes the next', () => {
    const first = entry({
      id: 'first',
      createdAt: new Date('2026-03-01T10:00:00Z'),
    });
    const second = entry({
      id: 'second',
      createdAt: new Date('2026-03-02T10:00:00Z'),
    });
    expect(
      selectBestWaitlistEntry(slot, [first, second], {
        now,
        alreadyOfferedEntryIds: new Set(['first']),
      })?.id,
    ).toBe('second');
  });

  it('does not mutate the input', () => {
    const list = [
      entry({ id: 'x', createdAt: new Date('2026-03-05T10:00:00Z') }),
      entry({ id: 'y', createdAt: new Date('2026-03-01T10:00:00Z') }),
    ];
    selectBestWaitlistEntry(slot, list, { now });
    expect(list.map((e) => e.id)).toEqual(['x', 'y']);
  });
});

describe('computeOfferExpiry', () => {
  it('uses the ttl when the slot is far away', () => {
    expect(computeOfferExpiry(now, slot.start, 60)?.toISOString()).toBe(
      '2026-03-10T09:00:00.000Z',
    );
  });

  it('closes shortly before a slot that is closer than the ttl', () => {
    const soonSlot = new Date(now.getTime() + 40 * 60_000);
    expect(computeOfferExpiry(now, soonSlot, 60)?.toISOString()).toBe(
      '2026-03-10T08:30:00.000Z',
    );
  });

  it('returns null when there is no room for an offer', () => {
    expect(
      computeOfferExpiry(now, new Date(now.getTime() + 5 * 60_000)),
    ).toBeNull();
  });
});
