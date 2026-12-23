import {
  headline,
  lastFullWeek,
  renderReportHtml,
  reportRows,
  summarise,
  type ReportVisit,
  type WeeklyReport,
} from '../weekly-report';
import { WeeklyReportService } from '../weekly-report.service';

const TZ = 'Africa/Johannesburg';
const at = (iso: string) => new Date(iso);

const visit = (wait: number | null, over: Partial<ReportVisit> = {}) => {
  const waitingStart = at('2026-12-15T08:00:00Z');
  return {
    currentState: 'COMPLETED',
    waitingStart,
    serviceStart:
      wait === null ? null : new Date(waitingStart.getTime() + wait * 60_000),
    arrivedAt: waitingStart,
    rating: null,
    serviceName: 'Consultation',
    ...over,
  };
};

describe('lastFullWeek', () => {
  it('runs Monday to Monday on the business clock, not UTC', () => {
    // Monday 00:30 in Johannesburg is still Sunday in UTC.
    const w = lastFullWeek(at('2026-12-20T22:30:00Z'), TZ);
    expect(w.from.toISOString()).toBe('2026-12-13T22:00:00.000Z');
    expect(w.to.toISOString()).toBe('2026-12-20T22:00:00.000Z');
  });
});

describe('summarise', () => {
  it('uses the middle wait, so one forgotten visit cannot distort the week', () => {
    const week = summarise([visit(10), visit(12), visit(14), visit(5000)], TZ);
    expect(week.typicalWait).toBe(12);
    expect(week.served).toBe(4);
  });

  it('names a slow service only with enough visits to be fair', () => {
    const few = [visit(90, { serviceName: 'X-ray' })];
    const many = Array.from({ length: 6 }, () => visit(10));
    const dental = Array.from({ length: 5 }, () =>
      visit(30, { serviceName: 'Dental' }),
    );
    expect(summarise([...few, ...many], TZ).slowestService).toBeNull();
    expect(summarise([...few, ...many, ...dental], TZ).slowestService).toEqual({
      name: 'Dental',
      typicalWait: 30,
    });
  });

  it('gives the busiest hour in local time', () => {
    expect(summarise([visit(5)], TZ).busiest).toEqual({
      day: 'Tuesday',
      hour: 10,
      people: 1,
    });
  });
});

describe('the email', () => {
  const report = (current: ReportVisit[], previous: ReportVisit[]) =>
    ({
      from: at('2026-12-13T22:00:00Z'),
      to: at('2026-12-20T22:00:00Z'),
      timezone: TZ,
      current: summarise(current, TZ),
      previous: summarise(previous, TZ),
    }) satisfies WeeklyReport;

  it('says plainly whether waits got shorter', () => {
    expect(headline(report([visit(12)], [visit(20)]))).toBe(
      'You served 1 person. The typical wait was 12 minutes, 8 minutes shorter than the week before.',
    );
    expect(headline(report([visit(null)], []))).toBe(
      'You served 1 person last week.',
    );
  });

  it('escapes names typed by the business', () => {
    const slow = Array.from({ length: 5 }, () =>
      visit(30, { serviceName: '<img src=x>' }),
    );
    const other = Array.from({ length: 5 }, () => visit(3));
    const r = report([...slow, ...other], []);
    expect(reportRows(r).some((x) => x.value === '<img src=x>')).toBe(true);
    const html = renderReportHtml(r, { analytics: 'a', settings: 'b' });
    expect(html).not.toContain('<img src=x>');
  });
});

describe('WeeklyReportService.sendDue', () => {
  const build = (settings: unknown = null, visits = 3) => {
    const row = {
      ...visit(10),
      actualArrival: at('2026-12-15T08:00:00Z'),
      checkInTime: null,
      service: { name: 'Consultation' },
    };
    const prisma = {
      location: {
        findMany: jest
          .fn()
          .mockResolvedValue([{ tenantId: 't1', timezone: TZ }]),
        findFirst: jest.fn().mockResolvedValue({ timezone: TZ }),
      },
      user: {
        findMany: jest
          .fn()
          .mockResolvedValue([
            { email: 'owner@example.test', personalSettings: settings },
          ]),
      },
      tenant: { findUnique: jest.fn().mockResolvedValue({ name: 'Clinic' }) },
      visit: {
        findMany: jest
          .fn()
          .mockResolvedValue(Array.from({ length: visits }, () => row)),
      },
    };
    const email = { send: jest.fn().mockResolvedValue({ success: true }) };
    return {
      email,
      prisma,
      service: new WeeklyReportService(prisma as never, email as never),
    };
  };
  const monday7 = at('2026-12-21T05:10:00Z');

  it('goes to owners at 07:00 on Monday local time, and at no other hour', async () => {
    const { service, email, prisma } = build();
    await service.sendDue(at('2026-12-21T07:10:00Z'));
    expect(email.send).not.toHaveBeenCalled();
    await service.sendDue(monday7);
    expect(email.send).toHaveBeenCalledTimes(1);
    expect(prisma.user.findMany.mock.calls[0][0].where.role.in).toContain(
      'OWNER',
    );
  });

  it('respects the off switch and stays silent after an empty week', async () => {
    const off = build({ weeklyReport: false });
    await off.service.sendDue(monday7);
    expect(off.email.send).not.toHaveBeenCalled();
    const empty = build(null, 0);
    await empty.service.sendDue(monday7);
    expect(empty.email.send).not.toHaveBeenCalled();
  });
});
