import { CUSTOMER_MESSAGES, MESSAGE_DETAILS } from '@yq/shared';
import { customerEmail } from '../../email/templates/customer-emails';
import { messageWords, ownWords } from '../message-words';

const facts = {
  customerName: 'Lerato',
  ticketNumber: 'A042',
  serviceName: 'Haircut',
  businessName: 'Studio Zanele',
  venueName: 'Melville',
  dateTime: 'Fri 25 Dec at 09:00',
  roomName: 'Ayanda (Chair 2)',
  amountPaid: 'R250.00',
  stepName: 'Wash',
  queuePosition: 3,
  etaMinutes: 20,
  trackingUrl: 'https://studio.test/t/1',
};
const everything = (words: ReturnType<typeof messageWords>) =>
  JSON.stringify(words);

describe('the words of a customer message', () => {
  it.each(CUSTOMER_MESSAGES.map((m) => [m.event]))(
    '%s never shows a bare detail, known or not',
    (event) => {
      for (const known of [facts, {}]) {
        const text = everything(messageWords(event, known));
        expect(text).not.toMatch(/\{\{|undefined|null/);
      }
    },
  );

  it.each(CUSTOMER_MESSAGES.map((m) => [m.event, m] as const))(
    '%s offers the owner only details that exist and that its own text uses',
    (_, m) => {
      const used = [...`${m.title} ${m.body}`.matchAll(/\{\{(\w+)\}\}/g)].map(
        (d) => d[1],
      );
      expect(m.details).toEqual(expect.arrayContaining(used));
      for (const d of m.details) expect(MESSAGE_DETAILS[d]).toBeTruthy();
    },
  );

  it('says where to go when a customer is called', () => {
    expect(messageWords('TICKET_CALLED', facts).whatsapp).toContain(
      'Please go to *Ayanda (Chair 2)*',
    );
    expect(messageWords('TICKET_CALLED', {}).whatsapp).toContain(
      'the front desk',
    );
  });

  it("uses the owner's words, with the details filled in, on the channel they are for", () => {
    const words = messageWords('APPOINTMENT_BOOKED', facts, {
      emailSubject: 'See you {{dateTime}}, {{customer_name}}',
      whatsapp: 'Yes! *{{serviceName}}* it is.',
    });
    expect(words.email.subject).toBe('See you Fri 25 Dec at 09:00, Lerato');
    expect(words.whatsapp).toBe('Yes! *Haircut* it is.');
    // Not touched by the owner: still the standard text.
    expect(words.email.body).toContain('you are booked for *Haircut*');
  });

  it('adds a reason to any wording, and leaves out the link where a button leads', () => {
    const words = messageWords(
      'VISIT_CANCELLED',
      facts,
      { whatsapp: 'Sorry, cancelled.' },
      { note: 'Reason: we are closed.', footer: 'Powered by Qmova' },
    );
    expect(words.whatsapp).toBe(
      'Sorry, cancelled.\n\nReason: we are closed.\n\nPowered by Qmova',
    );
    expect(words.email.body).toContain('Reason: we are closed.');
    expect(words.email.body).not.toContain('https://');
    expect(words.email.body).not.toContain('Powered by');
  });

  it('keeps only the lines without a link when there is no link', () => {
    const { trackingUrl: _none, ...rest } = facts;
    const { whatsapp } = messageWords('APPOINTMENT_BOOKED', rest);
    expect(whatsapp).toContain('you are booked');
    expect(whatsapp).not.toContain('cancel your booking');
  });

  it('finds wording saved under an older name', async () => {
    const own = await ownWords(
      {
        whatsAppTemplate: {
          findMany: jest
            .fn()
            .mockResolvedValue([{ key: 'queue_joined', content: 'Hello!' }]),
        },
        tenantEmailSettings: {
          findUnique: jest.fn().mockResolvedValue({
            templateOverrides: { TICKET_INTAKE: { subject: 'Hi', extra: 1 } },
          }),
        },
      } as never,
      't1',
      'WALK_IN_CHECKIN',
      { pushTemplateOverrides: { WALK_IN_CHECKIN: { title: '  ' } } },
    );
    expect(own).toMatchObject({ whatsapp: 'Hello!', emailSubject: 'Hi' });
    expect(own.alertTitle).toBeUndefined();
  });
});

describe('the email of a customer message', () => {
  const brand = { displayName: 'Studio Zanele', brandColor: '#7A1F5C' };
  const visit = {
    id: 'v1',
    ticket: 'A042',
    service: 'Haircut',
    place: 'Studio Zanele (Melville)',
    start: new Date('2026-12-25T07:00:00Z'),
    end: new Date('2026-12-25T08:15:00Z'),
    timezone: 'Africa/Johannesburg',
    link: 'https://studio.test/t/1',
  };
  const email = (event: string, extra: object = {}) =>
    customerEmail(
      event,
      messageWords(event, facts).email,
      { ...visit, ...extra },
      brand,
    );

  it('puts a booking in the calendar for as long as it takes', () => {
    expect(email('APPOINTMENT_BOOKED').calendarEvent).toMatchObject({
      startTime: visit.start,
      endTime: visit.end,
    });
  });

  it('moves the same calendar entry when the booking moves', () => {
    const read = (event: string, field: string) =>
      new RegExp(`^${field}:(.*)$`, 'm').exec(email(event).icsContent!)?.[1];
    jest.useFakeTimers().setSystemTime(new Date('2026-12-20T08:00:00Z'));
    const [uid, first] = ['UID', 'SEQUENCE'].map((f) =>
      read('APPOINTMENT_BOOKED', f),
    );
    jest.setSystemTime(new Date('2026-12-21T08:00:00Z'));
    expect(read('APPOINTMENT_RESCHEDULED', 'UID')).toBe(uid);
    expect(Number(read('APPOINTMENT_RESCHEDULED', 'SEQUENCE'))).toBeGreaterThan(
      Number(first),
    );
    jest.useRealTimers();
  });

  it('gives five stars to tap, and none when ratings are off', () => {
    const asks = email('VISIT_COMPLETED_REVIEW', { askForRating: true }).html;
    for (const n of [1, 2, 3, 4, 5]) expect(asks).toContain(`rating=${n}`);
    expect(
      email('VISIT_COMPLETED_REVIEW', { askForRating: false }).html,
    ).not.toContain('rating=');
  });

  it('cannot be broken by what somebody typed', () => {
    const { html } = customerEmail(
      'APPOINTMENT_BOOKED',
      { subject: 'x', body: 'Hi <img src=x onerror=alert(1)>' },
      visit,
      brand,
    );
    expect(html).not.toContain('<img src=x');
  });
});
