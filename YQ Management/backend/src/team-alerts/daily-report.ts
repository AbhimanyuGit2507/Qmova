import { formatInTimeZone, fromZonedTime, toZonedTime } from 'date-fns-tz';
import { SAME_DAY_REPORT_FROM } from '@yq/shared';
import { DEFAULT_COLOR } from '../email/tenant-look';
import {
  escapeHtml,
  renderEmailButton,
} from '../email/templates/email-base.template';
import {
  minutes,
  summarise,
  type ReportVisit,
  type WeekSummary,
} from '../analytics/weekly-report';

export interface DayVisit extends ReportVisit {
  locationId: string;
  slaStatus: string;
  feedbackText: string | null;
  displayId: string | null;
}

export interface DayNumbers extends WeekSummary {
  cancelled: number;
  /** People who waited past the alert limit. */
  tooLong: number;
}

export interface DailyReport {
  /** The day it is about, as YYYY-MM-DD on the business's clock. */
  day: string;
  timezone: string;
  now: DayNumbers;
  /** The same weekday a week earlier. */
  before: DayNumbers;
  branches: { name: string; now: DayNumbers }[];
  /** Money that came in, per currency, in minor units. Left out: not shown. */
  money?: { currency: string; amount: number; before: number }[];
  low: { rating: number; words: string | null; ticket: string | null }[];
  ahead: { count: number; first: Date | null; label: string };
  unanswered: number;
}

const DAY = /^\d{4}-\d{2}-\d{2}$/;

/** Start and end of a day on the business's clock. */
export function dayRange(day: string, timezone: string) {
  if (!DAY.test(day)) throw new Error('Not a day');
  const start = new Date(`${day}T00:00:00`);
  const at = (add: number) => {
    const d = new Date(start);
    d.setDate(d.getDate() + add);
    return fromZonedTime(d, timezone);
  };
  return {
    from: at(0),
    to: at(1),
    weekBeforeFrom: at(-7),
    weekBeforeTo: at(-6),
    dayAfterTo: at(2),
  };
}

/** Which day a report sent now is about: yesterday in the morning, today later on. */
export function reportDay(now: Date, timezone: string): string {
  const local = toZonedTime(now, timezone);
  if (local.getHours() < SAME_DAY_REPORT_FROM)
    local.setDate(local.getDate() - 1);
  const two = (n: number) => String(n).padStart(2, '0');
  return `${local.getFullYear()}-${two(local.getMonth() + 1)}-${two(local.getDate())}`;
}

export function dayNumbers(visits: DayVisit[], timezone: string): DayNumbers {
  return {
    ...summarise(visits, timezone),
    cancelled: visits.filter((v) => v.currentState === 'CANCELLED').length,
    tooLong: visits.filter((v) => v.slaStatus === 'BREACHED').length,
  };
}

export const nothingHappened = (r: DailyReport): boolean =>
  !r.now.served &&
  !r.now.noShows &&
  !r.now.cancelled &&
  !r.money?.some((m) => m.amount > 0);

const people = (n: number) => `${n} ${n === 1 ? 'person' : 'people'}`;

export function dayHeadline(r: DailyReport): string {
  const { served, typicalWait } = r.now;
  const first = `You served ${people(served)}`;
  if (typicalWait === null) return `${first}.`;
  const wait = `${first}. The typical wait was ${minutes(typicalWait)}`;
  const old = r.before.typicalWait;
  if (old === null) return `${wait}.`;
  const diff = old - typicalWait;
  const weekday = formatInTimeZone(
    dayRange(r.day, r.timezone).weekBeforeFrom,
    r.timezone,
    'EEEE',
  );
  if (diff === 0) return `${wait}, the same as last ${weekday}.`;
  return `${wait}, ${minutes(Math.abs(diff))} ${diff > 0 ? 'shorter' : 'longer'} than last ${weekday}.`;
}

export const moneyText = (amount: number, currency: string): string =>
  new Intl.NumberFormat('en-ZA', { style: 'currency', currency }).format(
    amount / 100,
  );

const versus = (now: number, before: number, less = 'less') => {
  if (now === before) return 'same as a week earlier';
  return `${Math.abs(now - before)} ${now > before ? 'more' : less} than a week earlier`;
};

export function dayRows(
  r: DailyReport,
): { label: string; value: string; note?: string }[] {
  const { now, before } = r;
  const rows: { label: string; value: string; note?: string }[] = [
    {
      label: 'People served',
      value: String(now.served),
      note: versus(now.served, before.served, 'fewer'),
    },
  ];
  if (now.longWait !== null)
    rows.push({
      label: 'Longest waits',
      value: minutes(now.longWait),
      note: '9 in 10 people waited no longer than this',
    });
  if (now.tooLong)
    rows.push({
      label: 'Waited past your limit',
      value: String(now.tooLong),
      note: versus(now.tooLong, before.tooLong, 'fewer'),
    });
  rows.push({
    label: 'Did not show up',
    value: String(now.noShows),
    note: versus(now.noShows, before.noShows, 'fewer'),
  });
  if (now.cancelled || before.cancelled)
    rows.push({
      label: 'Cancelled',
      value: String(now.cancelled),
      note: versus(now.cancelled, before.cancelled, 'fewer'),
    });
  for (const m of r.money ?? [])
    rows.push({
      label: 'Payments received',
      value: moneyText(m.amount, m.currency),
      note: `${moneyText(m.before, m.currency)} a week earlier`,
    });
  if (now.rating !== null)
    rows.push({
      label: 'Average rating',
      value: `${now.rating} out of 5`,
      note: `from ${now.ratings} rating${now.ratings === 1 ? '' : 's'}`,
    });
  if (now.busiest)
    rows.push({
      label: 'Busiest hour',
      value: `${String(now.busiest.hour).padStart(2, '0')}:00`,
      note: `${now.busiest.people} arrival${now.busiest.people === 1 ? '' : 's'}`,
    });
  return rows;
}

/** What the reader may want to do something about today. */
export function thingsToDo(r: DailyReport): string[] {
  const todo: string[] = [];
  if (r.unanswered)
    todo.push(
      `${r.unanswered} customer message${r.unanswered === 1 ? ' waits' : 's wait'} for an answer in your Inbox.`,
    );
  if (
    r.now.tooLong &&
    r.now.tooLong * 5 >= r.now.served &&
    r.now.slowestService
  )
    todo.push(
      `Most of the waiting was for ${r.now.slowestService.name}. One more person there at ${String(r.now.busiest?.hour ?? 9).padStart(2, '0')}:00 would help.`,
    );
  if (r.now.noShows >= 3 && r.now.noShows * 5 >= r.now.served + r.now.noShows)
    todo.push(
      'Many people did not show up. Check that reminders are on in your message settings.',
    );
  return todo;
}

const cell = (html: string, right = false) =>
  `<td class="border-line" style="padding:12px 0;border-bottom:1px solid #f0f0f2;${right ? 'text-align:right;' : ''}">${html}</td>`;
const small = (t: string) =>
  `<span class="subdued-text" style="font-size:13px;color:#52525b;">${escapeHtml(t)}</span>`;
const strong = (t: string) =>
  `<strong class="heading-text" style="font-size:16px;color:#18181b;">${escapeHtml(t)}</strong>`;
const heading = (t: string) =>
  `<h3 class="heading-text" style="margin:28px 0 8px;font-size:16px;color:#18181b;">${escapeHtml(t)}</h3>`;
export const bullets = (lines: string[]) =>
  `<ul style="margin:0;padding-left:20px;">${lines
    .map(
      (l) =>
        `<li class="body-text" style="margin:0 0 8px;font-size:15px;line-height:1.5;color:#334155;">${escapeHtml(l)}</li>`,
    )
    .join('')}</ul>`;

export function renderDailyHtml(
  r: DailyReport,
  opts: { analytics: string; alsoToday?: string[] },
): string {
  const rows = dayRows(r)
    .map(
      (row) =>
        `<tr>${cell(small(row.label))}${cell(`${strong(row.value)}${row.note ? `<br>${small(row.note)}` : ''}`, true)}</tr>`,
    )
    .join('');
  const branches =
    r.branches.length > 1
      ? heading('Per branch') +
        `<table width="100%" cellspacing="0" cellpadding="0">${r.branches
          .map(
            (b) =>
              `<tr>${cell(small(b.name))}${cell(
                `${strong(`${b.now.served} served`)}<br>${small(
                  [
                    b.now.typicalWait === null
                      ? ''
                      : `typical wait ${minutes(b.now.typicalWait)}`,
                    b.now.noShows ? `${b.now.noShows} did not show up` : '',
                  ]
                    .filter(Boolean)
                    .join(', '),
                )}`,
                true,
              )}</tr>`,
          )
          .join('')}</table>`
      : '';
  const todo = thingsToDo(r);
  const low = r.low.map(
    (l) =>
      `${l.rating} out of 5${l.ticket ? ` (${l.ticket})` : ''}${l.words ? `: “${l.words}”` : ''}`,
  );
  const ahead = r.ahead.count
    ? `${r.ahead.count} booking${r.ahead.count === 1 ? '' : 's'}${r.ahead.first ? `, the first at ${formatInTimeZone(r.ahead.first, r.timezone, 'HH:mm')}` : ''}.`
    : 'No bookings yet.';
  return `
    <p class="subdued-text" style="margin:0 0 4px;font-size:14px;color:#52525b;">${formatInTimeZone(dayRange(r.day, r.timezone).from, r.timezone, 'EEEE d MMMM')}</p>
    <p class="heading-text" style="margin:0 0 12px;font-size:18px;line-height:1.5;color:#18181b;">${escapeHtml(dayHeadline(r))}</p>
    ${todo.length ? heading('Worth a look') + bullets(todo) : ''}
    ${todo.length ? heading('The day in numbers') : ''}
    <table width="100%" cellspacing="0" cellpadding="0">${rows}</table>
    ${branches}
    ${low.length ? heading('Low ratings') + bullets(low) : ''}
    ${opts.alsoToday?.length ? heading('Also happened') + bullets(opts.alsoToday) : ''}
    ${heading(r.ahead.label)}<p class="body-text" style="margin:0;font-size:15px;color:#334155;">${escapeHtml(ahead)}</p>
    ${renderEmailButton({ text: 'See the details', url: opts.analytics, bgColor: DEFAULT_COLOR })}`;
}

export function dailyText(r: DailyReport, alsoToday: string[] = []): string {
  return [
    dayHeadline(r),
    ...dayRows(r).map(
      (x) => `${x.label}: ${x.value}${x.note ? ` (${x.note})` : ''}`,
    ),
    ...thingsToDo(r),
    ...alsoToday,
  ].join('\n');
}
