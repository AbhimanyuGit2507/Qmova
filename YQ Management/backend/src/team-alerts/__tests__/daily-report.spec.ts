import {
  type DailyReport,
  type DayVisit,
  dayHeadline,
  dayNumbers,
  dayRange,
  nothingHappened,
  renderDailyHtml,
  reportDay,
  thingsToDo,
} from '../daily-report';
import { nextReportTime } from '../team-alerts.service';

const TZ = 'Africa/Johannesburg';
const at = (iso: string) => new Date(iso);

const visit = (wait: number, over: Partial<DayVisit> = {}): DayVisit => ({
  currentState: 'COMPLETED',
  waitingStart: at('2026-12-15T08:00:00Z'),
  serviceStart: new Date(at('2026-12-15T08:00:00Z').getTime() + wait * 60_000),
  arrivedAt: at('2026-12-15T08:00:00Z'),
  rating: null,
  feedbackText: null,
  displayId: 'A-001',
  slaStatus: 'OK',
  serviceName: 'Consultation',
  locationId: 'b1',
  ...over,
});

const report = (now: DayVisit[], before: DayVisit[] = []): DailyReport => ({
  day: '2026-12-15',
  timezone: TZ,
  now: dayNumbers(now, TZ),
  before: dayNumbers(before, TZ),
  branches: [],
  low: [],
  ahead: { count: 0, first: null, label: 'Today' },
  unanswered: 0,
});

describe('which day a report is about', () => {
  it('is yesterday in the morning and today in the evening, on the business clock', () => {
    // 00:30 in Johannesburg on the 16th is still the 15th in UTC.
    expect(reportDay(at('2026-12-15T22:30:00Z'), TZ)).toBe('2026-12-15');
    expect(reportDay(at('2026-12-16T05:00:00Z'), TZ)).toBe('2026-12-15');
    expect(reportDay(at('2026-12-16T16:00:00Z'), TZ)).toBe('2026-12-16');
  });

  it('runs from midnight to midnight, also when the clocks change', () => {
    const d = dayRange('2026-03-29', 'Europe/Berlin');
    expect(d.from.toISOString()).toBe('2026-03-28T23:00:00.000Z');
    expect(d.to.toISOString()).toBe('2026-03-29T22:00:00.000Z');
    expect(() => dayRange('tomorrow', TZ)).toThrow();
  });

  it('puts daily lines ten minutes after the report', () => {
    const now = at('2026-12-15T10:00:00Z'); // 12:00 there
    expect(nextReportTime(now, TZ, 7).toISOString()).toBe(
      '2026-12-16T05:10:00.000Z',
    );
    expect(nextReportTime(now, TZ, 18).toISOString()).toBe(
      '2026-12-15T16:10:00.000Z',
    );
  });
});

describe('the daily report', () => {
  it('compares with the same weekday', () => {
    expect(dayHeadline(report([visit(12)], [visit(20)]))).toBe(
      'You served 1 person. The typical wait was 12 minutes, 8 minutes shorter than last Tuesday.',
    );
    expect(dayHeadline(report([visit(12)], [visit(12)]))).toContain(
      'the same as last Tuesday',
    );
  });

  it('counts waits past the limit, no-shows and cancellations', () => {
    const r = report([
      visit(50, { slaStatus: 'BREACHED' }),
      visit(5, { currentState: 'NO_SHOW', serviceStart: null }),
      visit(5, { currentState: 'CANCELLED', serviceStart: null }),
    ]);
    expect(r.now).toMatchObject({
      served: 1,
      noShows: 1,
      cancelled: 1,
      tooLong: 1,
    });
  });

  it('is silent about a closed day', () => {
    expect(nothingHappened(report([]))).toBe(true);
    expect(nothingHappened(report([visit(5)]))).toBe(false);
  });

  it('names what needs a look', () => {
    const r = report([visit(5)]);
    r.unanswered = 2;
    expect(thingsToDo(r)).toEqual([
      '2 customer messages wait for an answer in your Inbox.',
    ]);
  });

  it('escapes what customers and businesses typed', () => {
    const r = report([visit(5)]);
    r.low = [{ rating: 1, words: '<img src=x>', ticket: '<b>' }];
    r.branches = ['<i>One</i>', 'Two'].map((name) => ({ name, now: r.now }));
    const html = renderDailyHtml(r, {
      analytics: 'https://x.test',
      alsoToday: ['<script>'],
    });
    for (const bad of ['<img src=x>', '<b>', '<i>', '<script>'])
      expect(html).not.toContain(bad);
  });
});
