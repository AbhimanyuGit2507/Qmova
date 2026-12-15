import { ServiceService } from '../service.service';

describe('ServiceService.getAvailableDates provider filter', () => {
  // A month safely in the future so "today" bounds never interfere.
  const now = new Date();
  const target = new Date(now.getFullYear(), now.getMonth() + 1, 1);
  const month = target.getMonth() + 1;
  const year = target.getFullYear();
  const mm = String(month).padStart(2, '0');

  const build = (staff: any) => {
    const prisma: any = {
      service: {
        findUnique: jest.fn().mockResolvedValue({
          id: 's1',
          tenantId: 't1',
          allowAppointments: true,
          useLocationHours: false,
          maxDaysInAdvance: 120,
          businessHoursOverride: {
            monday: { open: '09:00', close: '17:00' },
            tuesday: { open: '09:00', close: '17:00' },
            wednesday: { open: '09:00', close: '17:00' },
            thursday: { open: '09:00', close: '17:00' },
            friday: { open: '09:00', close: '17:00' },
            saturday: { open: '09:00', close: '17:00' },
            sunday: { open: '09:00', close: '17:00' },
          },
          location: { timezone: 'UTC' },
        }),
      },
      staff: { findFirst: jest.fn().mockResolvedValue(staff) },
    };
    return { svc: new ServiceService(prisma, {} as any, {} as any), prisma };
  };

  const weekday = (d: string) =>
    new Date(`${d}T12:00:00`)
      .toLocaleDateString('en-US', { weekday: 'long' })
      .toUpperCase();

  it('returns every open day without a provider', async () => {
    const { svc, prisma } = build(null);
    const dates = await svc.getAvailableDates('s1', month, year);
    expect(dates.length).toBe(new Date(year, month, 0).getDate());
    expect(prisma.staff.findFirst).not.toHaveBeenCalled();
  });

  it('keeps only the provider working days minus their exception dates', async () => {
    // First Monday of the month: a day the provider works, but takes off.
    const firstMonday = [...Array(7).keys()]
      .map((i) => `${year}-${mm}-${String(i + 1).padStart(2, '0')}`)
      .find((d) => weekday(d) === 'MONDAY')!;
    const off = firstMonday;
    const { svc, prisma } = build({
      weeklySchedule: [
        { day: 'MONDAY', startTime: '09:00', endTime: '17:00', enabled: true },
        {
          day: 'TUESDAY',
          startTime: '09:00',
          endTime: '17:00',
          enabled: false,
        },
      ],
      exceptionDates: [{ date: off }],
    });
    const dates = await svc.getAvailableDates('s1', month, year, 'staff-1');

    expect(prisma.staff.findFirst).toHaveBeenCalledWith(
      expect.objectContaining({ where: { id: 'staff-1', tenantId: 't1' } }),
    );
    expect(dates.length).toBeGreaterThan(0);
    expect(dates.every((d) => weekday(d) === 'MONDAY')).toBe(true);
    expect(dates).not.toContain(off);
  });

  it('returns nothing for a provider outside the service tenant', async () => {
    const { svc } = build(null);
    await expect(
      svc.getAvailableDates('s1', month, year, 'foreign-staff'),
    ).resolves.toEqual([]);
  });
});
