import ical, { ICalCalendarMethod } from 'ical-generator';
import { customerMessage, DEFAULT_PRIMARY } from '@yq/shared';
import { systemEmail } from '../../config/public-identity';
import { branchMoment } from '../../utils/branch-time';
import { createBrandEmailLayout, emailText } from '../email-layout';
import { readableOnWhite } from '../tenant-look';
import { escapeHtml, renderEmailButton } from './email-base.template';
import type {
  CompiledEmailOutput,
  EmailVisit,
  TenantBrandConfig,
} from './template-types';

/** Message text as HTML: *bold*, new lines and links are kept. */
export const textToHtml = (text: string, linkColor = DEFAULT_PRIMARY): string =>
  escapeHtml(text)
    .replace(/\*(\S(?:.*?\S)?)\*/g, '<strong>$1</strong>')
    .replace(
      /https?:\/\/[^\s<]+[^\s<.,)]/g,
      (url) =>
        `<a href="${url}" target="_blank" rel="noopener noreferrer" style="color: ${linkColor}; word-break: break-word;">${url}</a>`,
    )
    .replace(/\n/g, '<br/>');

type Row = [label: string, value: string | undefined];

const card = (rows: Row[]): string => {
  const shown = rows.filter(([, value]) => value);
  if (!shown.length) return '';
  const cells = shown.map(([label, value], i) => {
    const line = i ? 'border-top: 1px solid #e2e8f0; ' : '';
    return `<tr>
  <td class="subdued-text border-line" style="${line}padding: 10px 12px 10px 0; vertical-align: top; width: 90px; font-size: 14px; line-height: 1.6; color: #64748b;">${label}</td>
  <td class="heading-text border-line" style="${line}padding: 10px 0; vertical-align: top; font-size: 15px; line-height: 1.5; font-weight: 600; color: #0E1733;">${escapeHtml(value).replace(/\n/g, '<br/>')}</td>
</tr>`;
  });
  return `<table class="card-box" width="100%" border="0" cellspacing="0" cellpadding="0" style="margin: 20px 0; padding: 6px 18px; border: 1px solid #e2e8f0; border-radius: 12px; background-color: #f8fafc;">${cells.join('')}</table>`;
};

const ticketBox = (ticket: string): string =>
  `<div class="card-box" style="margin: 20px 0; padding: 18px; border: 1px solid #e2e8f0; border-radius: 12px; background-color: #f8fafc; text-align: center;">
  <span class="heading-text" style="font-size: 36px; line-height: 1.2; font-weight: 700; color: #0E1733;">${escapeHtml(ticket)}</span>
</div>`;

const stars = (link: string): string => {
  const url = (n: number) =>
    escapeHtml(`${link}${link.includes('?') ? '&' : '?'}rating=${n}`);
  const cells = [1, 2, 3, 4, 5].map(
    (n) => `<td align="center" style="padding: 0 4px;">
  <a href="${url(n)}" target="_blank" rel="noopener noreferrer" aria-label="${n} out of 5" style="display: block; width: 46px; padding: 8px 0 6px; border: 1px solid #e2e8f0; border-radius: 10px; background-color: #ffffff; text-align: center; text-decoration: none;">
    <span style="display: block; font-size: 22px; line-height: 24px; color: #f59e0b;">&#9733;</span>
    <span style="display: block; font-size: 13px; line-height: 16px; font-weight: 600; color: #334155;">${n}</span>
  </a>
</td>`,
  );
  return `<table align="center" border="0" cellspacing="0" cellpadding="0" style="margin: 22px auto;"><tr>${cells.join('')}</tr></table>`;
};

const lines = (...parts: (string | false | undefined)[]) =>
  parts.filter(Boolean).join('\n');

/** An invite that a later email about the same booking replaces. */
function invite(
  visit: EmailVisit & { start: Date },
  brand: TenantBrandConfig,
): Pick<CompiledEmailOutput, 'icsContent' | 'calendarEvent'> {
  const end = visit.end ?? new Date(visit.start.getTime() + 30 * 60_000);
  const event = {
    summary: `${visit.service || 'Booking'}, ${brand.displayName}`,
    description: lines(
      visit.staff && `With ${visit.staff}`,
      visit.ticket && `Ticket ${visit.ticket}`,
      visit.link && `Move or cancel: ${visit.link}`,
    ),
    location: [visit.place, visit.address].filter(Boolean).join(', '),
  };
  const email = brand.replyToEmail || systemEmail();
  const calendar = ical({ name: brand.displayName });
  calendar.method(ICalCalendarMethod.REQUEST);
  calendar.createEvent({
    ...event,
    id: visit.id,
    sequence: Math.floor(Date.now() / 1000),
    start: visit.start,
    end,
    timezone: visit.timezone,
    organizer: { name: brand.displayName, email },
  });
  return {
    icsContent: calendar.toString(),
    calendarEvent: {
      ...event,
      startTime: visit.start,
      endTime: end,
      organizerName: brand.displayName,
      organizerEmail: email,
    },
  };
}

/** One message to a customer as an email: the words, the facts that go with them, and one button. */
export function customerEmail(
  event: string,
  words: { subject: string; body: string },
  visit: EmailVisit,
  brand: TenantBrandConfig,
): CompiledEmailOutput {
  const message = customerMessage(event);
  const linkColor = readableOnWhite(brand.brandColor);
  const { start } = visit;
  const rows: Row[] =
    message?.group === 'BOOKINGS' && start
      ? [
          ['What', visit.service],
          ['When', branchMoment(start, visit.timezone)],
          ['With', visit.staff],
          ['Where', lines(visit.place, visit.address)],
          ['Ticket', visit.ticket],
        ]
      : [];
  const rating = visit.askForRating && visit.link ? stars(visit.link) : '';
  const extra =
    card(rows) +
    (event === 'WALK_IN_CHECKIN' && visit.ticket
      ? ticketBox(visit.ticket)
      : '') +
    (rating ||
      (visit.link
        ? renderEmailButton({
            // Nobody is asked to rate where ratings are off.
            text:
              message && event !== 'VISIT_COMPLETED_REVIEW'
                ? message.button
                : 'See your visit',
            url: visit.link,
            bgColor: brand.brandColor,
          })
        : ''));
  const paragraphs = words.body.split(/\n{2,}/);
  return {
    subject: words.subject,
    html: createBrandEmailLayout({
      title: words.subject,
      preheader: words.body.replace(/\*/g, '').split('\n')[0],
      brand,
      content:
        emailText(
          words.subject,
          ...paragraphs.map((p) => textToHtml(p, linkColor)),
        ) + extra,
    }),
    text: [
      words.body.replace(/\*(\S(?:.*?\S)?)\*/g, '$1'),
      rows
        .filter(([, value]) => value)
        .map(([label, value]) => `${label}: ${value!.replace('\n', ', ')}`)
        .join('\n'),
      visit.link,
    ]
      .filter(Boolean)
      .join('\n\n'),
    ...(message?.calendarInvite && start
      ? invite({ ...visit, start }, brand)
      : {}),
  };
}
