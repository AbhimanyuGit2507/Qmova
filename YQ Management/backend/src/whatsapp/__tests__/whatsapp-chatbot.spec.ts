import { WhatsappChatbot } from '../whatsapp.chatbot';

const haircut = {
  id: 's1',
  name: 'Haircut',
  basePrice: 28000,
  priceCurrency: 'ZAR',
  expectedDuration: 30,
  allowAppointments: true,
  location: { name: 'Rosebank', timezone: 'Africa/Johannesburg' },
  serviceFlow: null,
  queues: [{ id: 'q1' }],
};

/** One customer writing to one business. `say` gives back the answers. */
function chat(
  config: object = {},
  visits: object[] = [],
  service: object = haircut,
) {
  let session: Record<string, unknown> | null = null;
  const sent: string[] = [];
  const book = jest.fn((data) =>
    Promise.resolve([
      {
        id: 'new',
        displayId: 'Q009',
        accessToken: 'tok',
        currentState: 'SCHEDULED',
        data,
      },
    ]),
  );
  const cancelVisit = jest.fn();
  const save = ({ data }: { data: object }) => {
    session = { id: 'cs', ...session, ...data };
    return Promise.resolve(session);
  };
  const prisma = {
    chatSession: {
      findUnique: () => Promise.resolve(session),
      create: save,
      update: save,
    },
    location: {
      findMany: () => Promise.resolve([{ id: 'l1', name: 'Rosebank' }]),
    },
    service: {
      findMany: () => Promise.resolve([service]),
      findFirst: () => Promise.resolve(service),
    },
    serviceCatalogItem: { findMany: () => Promise.resolve([]) },
    customer: { findMany: () => Promise.resolve([{ name: 'Neo Dlamini' }]) },
    tenantPaymentAccount: { findUnique: () => Promise.resolve(null) },
    visit: { findMany: () => Promise.resolve(visits) },
    appointment: { findMany: () => Promise.resolve([]) },
  };
  // 09:00 and 14:00 in Johannesburg, whatever day is asked for.
  const getAvailableSlots = (_: string, day: string) =>
    Promise.resolve(
      ['07:00', '12:00'].map((t) => ({
        time: `${day}T${t}:00.000Z`,
        available: true,
      })),
    );
  const bot = new WhatsappChatbot(
    prisma as never,
    (_, text) => {
      sent.push(text);
      return Promise.resolve();
    },
    () => Promise.resolve(),
    { getAvailableSlots } as never,
    {} as never,
    { joinMultiple: book, cancelVisit } as never,
    {} as never,
  );
  const say = async (...messages: string[]) => {
    sent.length = 0;
    let result;
    for (const m of messages)
      result = await bot.process(
        {
          id: 't1',
          name: 'Studio Zanele',
          subdomain: 'zanele',
          chatbotConfig: config,
        },
        '27821234567',
        'jid',
        m,
      );
    return { answers: [...sent], last: sent[sent.length - 1], result };
  };
  return { say, book, cancelVisit };
}

const waiting = {
  id: 'v1',
  displayId: 'Q001',
  currentState: 'WAITING',
  service: { name: 'Haircut' },
  customer: { name: 'Neo Dlamini' },
  bookingPayments: [] as object[],
  visitSteps: [],
};

describe('the WhatsApp assistant', () => {
  it('shows only what the business switched on, numbered without gaps', async () => {
    const { say } = chat({
      quickReplies: { status: false, pay: false },
      booking: { mode: 'WALKIN_ONLY' },
    });
    const { last } = await say('Hello!');
    expect(last).toContain('1. Join the line\n2. ');
    expect(last).not.toContain('pay');
  });

  it('books the time the customer typed, on the clock of the branch', async () => {
    const { say, book } = chat();
    const { answers } = await say('book', '2', 'tomorrow', '2pm', 'yes');
    expect(answers[2]).toContain('09:00   14:00');
    expect(answers[3]).toContain('Neo Dlamini');
    const { customerName, bookings, inChat } = book.mock.calls[0][0];
    expect({ customerName, inChat }).toEqual({
      customerName: 'Neo Dlamini',
      inChat: true,
    });
    expect(bookings[0].scheduledFor).toMatch(/T12:00:00/);
    expect(answers[4]).toContain('at 14:00');
  });

  it('asks how many people are coming where the service wants to know', async () => {
    const { say, book } = chat({}, [], { ...haircut, asksPartySize: true });
    const { answers } = await say(
      'book',
      '2',
      'tomorrow',
      '2pm',
      'a few',
      'we are 4',
      'yes',
    );
    expect(answers[3]).toContain('How many people');
    expect(answers[4]).toContain('a number from 1 to 100');
    expect(book.mock.calls[0][0].bookings[0].accompanyingGuests).toBe(3);
    expect(answers[6]).toContain('For 4 people');
  });

  it('shows the free times again when the time is not one of them', async () => {
    const { say, book } = chat();
    const { last } = await say('book', '2', '1', '11:15');
    expect(last).toMatch(/^That time is not free/);
    expect(book).not.toHaveBeenCalled();
  });

  it('asks before it cancels', async () => {
    const { say, cancelVisit } = chat({}, [waiting]);
    expect((await say('please cancel my ticket')).last).toContain(
      'Reply YES to cancel',
    );
    await say('no');
    expect(cancelVisit).not.toHaveBeenCalled();
    await say('cancel', 'yes');
    expect(cancelVisit).toHaveBeenCalledWith(
      'v1',
      't1',
      undefined,
      'CUSTOMER',
      expect.any(String),
      { reasonCategory: 'CHAT' },
    );
  });

  it('leaves paid tickets to the team', async () => {
    const paid = {
      ...waiting,
      bookingPayments: [{ status: 'SUCCEEDED', amount: 28000 }],
    };
    const { say, cancelVisit } = chat({}, [paid]);
    expect((await say('cancel')).last).toContain('already paid');
    await say('yes');
    expect(cancelVisit).not.toHaveBeenCalled();
  });

  it('"cancel" in the middle of a booking only stops the booking', async () => {
    const { say, cancelVisit } = chat({}, [waiting]);
    expect((await say('book', '2', 'cancel')).last).toContain(
      'nothing was changed',
    );
    expect(cancelVisit).not.toHaveBeenCalled();
  });

  it('goes quiet once a person was asked for, until the menu is wanted', async () => {
    const { say } = chat();
    const asked = await say('can I speak to someone?');
    expect(asked.result).toMatchObject({ isHandoverEvent: true });
    expect((await say('are you there')).answers).toEqual([]);
    expect((await say('menu')).last).toContain('1. My ticket or booking');
  });

  it('does not answer a thank you', async () => {
    expect((await chat().say('Thanks!')).answers).toEqual([]);
  });
});
