import {
  type Person,
  branchesFor,
  deliveryFor,
  hearsBranch,
} from '../recipients';

const person = (over: Record<string, unknown> = {}) =>
  ({
    id: 'u1',
    email: 'a@b.test',
    name: 'A',
    role: 'OWNER',
    tenantId: 't1',
    isDemo: false,
    allowedLocationIds: [],
    allowedPages: [],
    personalSettings: null,
    alertSettings: null,
    memberships: [],
    ...over,
  }) as unknown as Person;

const limited = (locationIds: string[], status = 'ACTIVE') => [
  { tenantId: 't1', role: 'MANAGER', scope: 'BRANCHES', locationIds, status },
];

describe('who hears what', () => {
  it('starts owners with reports and wait alerts, and nobody with every booking', () => {
    expect(deliveryFor(person(), 'dailyReport')).toBe('INSTANT');
    expect(deliveryFor(person(), 'waitTooLong')).toBe('INSTANT');
    expect(deliveryFor(person(), 'newBooking')).toBe('OFF');
    expect(deliveryFor(person({ role: 'STAFF' }), 'waitTooLong')).toBe('OFF');
  });

  it('keeps the weekly report off for people who turned it off before', () => {
    const p = person({ personalSettings: { weeklyReport: false } });
    expect(deliveryFor(p, 'weeklyReport')).toBe('OFF');
    p.alertSettings = { choices: { weeklyReport: 'INSTANT' } } as never;
    expect(deliveryFor(p, 'weeklyReport')).toBe('INSTANT');
  });

  it('never writes to suspended people or examples', () => {
    expect(deliveryFor(person({ isDemo: true }), 'dailyReport')).toBe('OFF');
    expect(
      deliveryFor(
        person({ memberships: limited(['b1'], 'SUSPENDED') }),
        'dailyReport',
      ),
    ).toBe('OFF');
  });

  it('sends no numbers to front desk people who may not open Analytics', () => {
    const chosen = { choices: { dailyReport: 'INSTANT' } };
    const p = person({ role: 'MANAGER', alertSettings: chosen });
    expect(deliveryFor(p, 'dailyReport')).toBe('OFF');
    p.allowedPages = ['analytics'];
    expect(deliveryFor(p, 'dailyReport')).toBe('INSTANT');
  });

  it('stays inside the branches a person may see, whatever they chose', () => {
    const p = person({
      role: 'MANAGER',
      memberships: limited(['b1', 'b2']),
      alertSettings: { locationIds: ['b2', 'b9'] },
    });
    expect(branchesFor(p)).toEqual(['b2']);
    expect(hearsBranch(p, 'b1')).toBe(false);
    p.alertSettings = { locationIds: ['b9'] } as never;
    expect(branchesFor(p)).toEqual(['b1', 'b2']);
    expect(branchesFor(person())).toBeNull();
  });
});
