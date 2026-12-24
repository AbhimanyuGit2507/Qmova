import { DEFAULT_COLOR } from '../email/tenant-look';
import { formatInTimeZone, fromZonedTime, toZonedTime } from 'date-fns-tz';
import {
  escapeHtml,
  renderEmailButton,
} from '../email/templates/email-base.template';

export interface ReportVisit {
  currentState: string;
  waitingStart: Date | null;
  serviceStart: Date | null;
  arrivedAt: Date | null;
  rating: number | null;
  serviceName: string;
}

export interface WeekSummary {
  served: number;
  noShows: number;
  /** Middle wait in minutes; null when nobody was measured. */
  typicalWait: number | null;
  /** Nine in ten people waited no longer than this. */
  longWait: number | null;
  rating: number | null;
  ratings: number;
  busiest: { day: string; hour: number; people: number } | null;
  slowestService: { name: string; typicalWait: number } | null;
}

export interface WeeklyReport {
  from: Date;
  to: Date;
  timezone: string;
  current: WeekSummary;
  previous: WeekSummary;
}

/** A service needs this many measured waits before it is called slow. */
const MIN_SAMPLE = 5;
/** A wait over 12 hours is a visit nobody closed, not a real wait. */
const MAX_WAIT_MIN = 12 * 60;

const percentile = (values: number[], p: number): number | null => {
  if (!values.length) return null;
  const sorted = [...values].sort((a, b) => a - b);
  return Math.round(
    sorted[Math.min(sorted.length - 1, Math.floor(p * sorted.length))],
  );
};

const waitOf = (v: ReportVisit): number | null => {
  if (!v.waitingStart || !v.serviceStart) return null;
  const minutes =
    (v.serviceStart.getTime() - v.waitingStart.getTime()) / 60_000;
  return minutes >= 0 && minutes <= MAX_WAIT_MIN ? minutes : null;
};

/** The last full Monday-to-Sunday week on the business's own clock. */
export function lastFullWeek(now: Date, timezone: string) {
  const local = toZonedTime(now, timezone);
  const monday = new Date(local);
  monday.setHours(0, 0, 0, 0);
  monday.setDate(monday.getDate() - ((monday.getDay() + 6) % 7));
  const shift = (days: number) => {
    const d = new Date(monday);
    d.setDate(d.getDate() + days);
    return fromZonedTime(d, timezone);
  };
  return { previousFrom: shift(-14), from: shift(-7), to: shift(0) };
}

export function summarise(
  visits: ReportVisit[],
  timezone: string,
): WeekSummary {
  const waits: number[] = [];
  const byService = new Map<string, number[]>();
  const byHour = new Map<string, number>();
  const ratings: number[] = [];

  for (const v of visits) {
    if (v.rating) ratings.push(v.rating);
    if (v.arrivedAt) {
      const slot = formatInTimeZone(v.arrivedAt, timezone, 'EEEE|H');
      byHour.set(slot, (byHour.get(slot) ?? 0) + 1);
    }
    const wait = waitOf(v);
    if (wait === null) continue;
    waits.push(wait);
    byService.set(v.serviceName, [
      ...(byService.get(v.serviceName) ?? []),
      wait,
    ]);
  }

  const top = [...byHour].sort((a, b) => b[1] - a[1])[0];
  const slow = [...byService]
    .filter(([, w]) => w.length >= MIN_SAMPLE)
    .map(([name, w]) => ({ name, typicalWait: percentile(w, 0.5) ?? 0 }))
    .sort((a, b) => b.typicalWait - a.typicalWait);

  return {
    served: visits.filter((v) => v.currentState === 'COMPLETED').length,
    noShows: visits.filter((v) => v.currentState === 'NO_SHOW').length,
    typicalWait: percentile(waits, 0.5),
    longWait: percentile(waits, 0.9),
    rating: ratings.length
      ? Math.round((ratings.reduce((a, b) => a + b, 0) / ratings.length) * 10) /
        10
      : null,
    ratings: ratings.length,
    busiest: top
      ? {
          day: top[0].split('|')[0],
          hour: Number(top[0].split('|')[1]),
          people: top[1],
        }
      : null,
    // With one service there is nothing to compare it with.
    slowestService: slow.length > 1 ? slow[0] : null,
  };
}

const minutes = (n: number) => `${n} minute${n === 1 ? '' : 's'}`;
const hour = (h: number) => `${String(h).padStart(2, '0')}:00`;

function change(now: number | null, before: number | null, unit = '') {
  if (now === null || before === null) return '';
  const diff = Math.round((now - before) * 10) / 10;
  if (diff === 0) return 'same as the week before';
  return `${Math.abs(diff)}${unit} ${diff > 0 ? 'more' : 'less'} than the week before`;
}

/** One plain sentence that says what the week was like. */
export function headline({ current, previous }: WeeklyReport): string {
  const people = `${current.served} ${current.served === 1 ? 'person' : 'people'}`;
  if (current.typicalWait === null) return `You served ${people} last week.`;
  const wait = `You served ${people}. The typical wait was ${minutes(current.typicalWait)}`;
  if (previous.typicalWait === null) return `${wait}.`;
  const diff = previous.typicalWait - current.typicalWait;
  if (diff === 0) return `${wait}, the same as the week before.`;
  return `${wait}, ${minutes(Math.abs(diff))} ${diff > 0 ? 'shorter' : 'longer'} than the week before.`;
}

export function reportRows({
  current,
  previous,
}: WeeklyReport): { label: string; value: string; note: string }[] {
  const rows = [
    {
      label: 'People served',
      value: String(current.served),
      note: change(current.served, previous.served),
    },
    {
      label: 'Did not show up',
      value: String(current.noShows),
      note: change(current.noShows, previous.noShows),
    },
  ];
  if (current.longWait !== null) {
    rows.push({
      label: 'Longest waits',
      value: minutes(current.longWait),
      note: '9 in 10 people waited no longer than this',
    });
  }
  if (current.busiest) {
    rows.push({
      label: 'Busiest hour',
      value: `${current.busiest.day} ${hour(current.busiest.hour)}`,
      note: `${current.busiest.people} arrivals`,
    });
  }
  if (current.slowestService) {
    rows.push({
      label: 'Slowest service',
      value: current.slowestService.name,
      note: `typical wait ${minutes(current.slowestService.typicalWait)}`,
    });
  }
  if (current.rating !== null) {
    rows.push({
      label: 'Average rating',
      value: `${current.rating} out of 5`,
      note: `from ${current.ratings} rating${current.ratings === 1 ? '' : 's'}`,
    });
  }
  return rows;
}

export function renderReportHtml(
  report: WeeklyReport,
  links: { analytics: string; settings: string },
): string {
  const day = (d: Date) => formatInTimeZone(d, report.timezone, 'd MMMM');
  const rows = reportRows(report)
    .map(
      (r) => `<tr>
        <td style="padding:12px 0;border-bottom:1px solid #f0f0f2;font-size:14px;color:#52525b;">${escapeHtml(r.label)}</td>
        <td style="padding:12px 0;border-bottom:1px solid #f0f0f2;text-align:right;">
          <strong style="font-size:16px;color:#18181b;">${escapeHtml(r.value)}</strong><br>
          <span style="font-size:13px;color:#52525b;">${escapeHtml(r.note)}</span>
        </td>
      </tr>`,
    )
    .join('');
  return `
    <p style="font-size:14px;color:#52525b;">${day(report.from)} to ${day(new Date(report.to.getTime() - 1))}</p>
    <p style="font-size:18px;line-height:1.5;color:#18181b;">${escapeHtml(headline(report))}</p>
    <table width="100%" cellspacing="0" cellpadding="0">${rows}</table>
    ${renderEmailButton({ text: 'See the details', url: links.analytics, bgColor: DEFAULT_COLOR })}
    <p style="font-size:13px;color:#52525b;">You get this every Monday. <a href="${escapeHtml(links.settings)}" style="color:#52525b;">Turn it off</a>.</p>`;
}
