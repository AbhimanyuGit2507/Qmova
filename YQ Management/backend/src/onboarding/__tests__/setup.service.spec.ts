import { BadRequestException } from '@nestjs/common';
import { readSetupPlan, type SetupPlan } from '@yq/shared';
import type { PrismaService } from '../../prisma/prisma.service';
import type { SeatingService } from '../../seating/seating.service';
import type { ServiceFlowService } from '../../service-flow/service-flow.service';
import type { OnboardingService } from '../onboarding.service';
import { jsonIn, SetupService } from '../setup/setup.service';

const salon = { services: [{ name: 'Haircut' }], pay: 'end' };
const plan = readSetupPlan(salon) as SetupPlan;

describe('SetupService', () => {
  const prisma = {
    tenant: {
      findUnique: jest.fn(),
      update: jest.fn(),
    },
    tenantUsage: { findUnique: jest.fn(), upsert: jest.fn() },
    service: { count: jest.fn(), findMany: jest.fn() },
    seatingPlan: { findFirst: jest.fn() },
    serviceFlow: { updateMany: jest.fn() },
    $executeRaw: jest.fn(),
    $transaction: jest.fn(),
  };
  const onboarding = { provisionMulti: jest.fn() };
  const flows = { saveStepsForService: jest.fn() };
  const seating = { create: jest.fn() };
  const fetchMock = jest.fn();
  const realFetch = global.fetch;
  const env = process.env;
  let setup: SetupService;

  const says = (answer: unknown) =>
    fetchMock.mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          choices: [
            {
              message: {
                content:
                  typeof answer === 'string' ? answer : JSON.stringify(answer),
              },
            },
          ],
          usage: { total_tokens: 100 },
        }),
      ),
    );
  const asked = (call: number) => {
    const [, init] = fetchMock.mock.calls[call] as [string, { body: string }];
    return JSON.parse(init.body) as {
      model: string;
      messages: { content: string }[];
    };
  };

  beforeEach(() => {
    jest.resetAllMocks();
    process.env = { ...env, GROQ_API_KEY: 'key', GEMINI_API_KEY: '' };
    global.fetch = fetchMock as typeof fetch;
    prisma.tenant.findUnique.mockResolvedValue({ aiConfig: null });
    prisma.tenantUsage.findUnique.mockResolvedValue(null);
    prisma.tenantUsage.upsert.mockResolvedValue({});
    prisma.$transaction.mockImplementation((work: (tx: unknown) => unknown) =>
      work(prisma),
    );
    prisma.service.count.mockResolvedValue(0);
    setup = new SetupService(
      prisma as unknown as PrismaService,
      onboarding as unknown as OnboardingService,
      flows as unknown as ServiceFlowService,
      seating as unknown as SeatingService,
    );
  });
  afterAll(() => {
    global.fetch = realFetch;
    process.env = env;
  });

  describe('propose', () => {
    it('gives a ready-made set-up without asking a model', async () => {
      const res = await setup.propose('t', { template: 'dental_clinic' });
      expect(res).toMatchObject({ by: 'template', changes: [] });
      expect(res.plan?.services.length).toBeGreaterThan(0);
      expect(fetchMock).not.toHaveBeenCalled();
      await expect(setup.propose('t', { template: 'x_y' })).rejects.toThrow(
        BadRequestException,
      );
    });

    it('needs words', async () => {
      await expect(setup.propose('t', { message: '  ' })).rejects.toThrow(
        BadRequestException,
      );
    });

    it('turns words into a plan and counts one question', async () => {
      says({
        plan: salon,
        reply: 'I set up **haircuts** without stages.',
        question: 'How long does one take?',
        ideas: [
          'Add a beard trim',
          'Send WhatsApp reminders',
          'Offer a loyalty discount',
          'Add hair colour',
        ],
      });
      const res = await setup.propose('t', { message: 'I cut hair' });
      expect(res).toMatchObject({
        by: 'copilot',
        reply: 'I set up haircuts without steps.',
        ideas: ['Add a beard trim', 'Add hair colour'],
        changes: [],
      });
      expect(res.plan).toEqual(plan);
      expect(prisma.tenantUsage.upsert).toHaveBeenCalledWith(
        expect.objectContaining({
          create: expect.objectContaining({
            tenantId: 't',
            tokensUsed: 100,
            aiRequests: 1,
          }) as object,
        }),
      );
    });

    it('sends the current plan along and says what changed', async () => {
      says({
        plan: { ...salon, services: [{ name: 'Haircut', minutes: 45 }] },
        reply: 'Now 45 minutes.',
      });
      const res = await setup.propose('t', {
        message: 'make it 45 minutes',
        plan: salon,
        earlier: ['I cut hair'],
      });
      expect(res.changes).toEqual(['45 minutes']);
      expect(asked(0).messages[1].content).toContain('Current plan');
      expect(asked(0).messages[1].content).toContain('I cut hair');
    });

    it('asks another model when nothing changed or nothing can be read', async () => {
      says({ plan: salon, reply: 'Done.' });
      says({ plan: { ...salon, pay: 'arrival' }, reply: 'They pay first.' });
      const res = await setup.propose('t', {
        message: 'they pay first',
        plan: salon,
      });
      expect(res.changes).toEqual(['Customers pay when they arrive']);
      expect(asked(0).model).not.toBe(asked(1).model);

      says('Sorry, I cannot do that');
      says({ plan: { services: [] }, reply: 'I made it.' });
      says({ plan: salon, reply: 'Here it is.' });
      const next = await setup.propose('t', { message: 'I cut hair' });
      expect(next.reply).toBe('Here it is.');
    });

    it('is honest when no model changed anything', async () => {
      says({ plan: salon, reply: 'Done.' });
      says({ plan: salon, reply: 'Done.' });
      const res = await setup.propose('t', {
        message: 'do something odd',
        plan: salon,
      });
      expect(res.changes).toEqual([]);
      expect(res.plan).toEqual(plan);
      expect(res.reply).toMatch(/nothing was changed/i);
    });

    it('does not take today as the date of the event', async () => {
      const date = new Date().toISOString().slice(0, 10);
      const wedding = { ...salon, seating: { tables: 5, date } };
      says({ plan: wedding, reply: 'Done.' });
      const res = await setup.propose('t', { message: '300 guests, tables' });
      expect(res.plan?.seating?.date).toBeNull();
      says({ plan: wedding, reply: 'Done.' });
      const now = await setup.propose('t', { message: 'our wedding tonight' });
      expect(now.plan?.seating?.date).toBe(date);
    });

    it('says why when nothing needs to change', async () => {
      says({ plan: salon, reply: 'Done.', unchanged: 'It is so already.' });
      const res = await setup.propose('t', { message: 'x', plan: salon });
      expect(res).toMatchObject({ reply: 'It is so already.', changes: [] });
      expect(fetchMock).toHaveBeenCalledTimes(1);
    });

    it('passes on a question when there is no business in the words', async () => {
      says({
        plan: null,
        reply: 'I can set up a business.',
        question: 'What do you do?',
      });
      const res = await setup.propose('t', { message: 'what is the weather' });
      expect(res).toMatchObject({ plan: null, question: 'What do you do?' });
    });

    it('uses the closest ready-made set-up when every model is down', async () => {
      fetchMock.mockImplementation(() =>
        Promise.resolve(new Response('{}', { status: 500 })),
      );
      const res = await setup.propose('t', {
        message: 'a barbershop with haircuts and beard trims',
      });
      expect(res).toMatchObject({ by: 'template' });
      expect(res.plan?.businessType).toBe('barbershop');
      expect(res.reply).toMatch(/busy/);
      const none = await setup.propose('t', { message: 'hello there you' });
      expect(none).toMatchObject({ plan: null });
      expect(none.reply).toMatch(/busy/);
      // What they already have is never replaced.
      const kept = await setup.propose('t', { message: 'x', plan: salon });
      expect(kept.plan).toEqual(plan);
    });

    it('asks again after a badly formed answer', async () => {
      for (let i = 0; i < 3; i++)
        fetchMock.mockResolvedValueOnce(new Response('{}', { status: 400 }));
      says({ plan: salon, reply: 'Here it is.' });
      const res = await setup.propose('t', { message: 'I cut hair' });
      expect(res.by).toBe('copilot');
    });

    it('asks no model when the month is used up', async () => {
      prisma.tenantUsage.findUnique.mockResolvedValue({
        tokensUsed: 1,
        aiRequests: 500,
      });
      const res = await setup.propose('t', { message: 'a dental clinic' });
      expect(res.by).toBe('template');
      expect(fetchMock).not.toHaveBeenCalled();
    });
  });

  describe('apply', () => {
    const user = { tenantId: 't', role: 'OWNER' } as unknown as Parameters<
      SetupService['apply']
    >[0];
    beforeEach(() => {
      onboarding.provisionMulti.mockResolvedValue({
        locations: [{ locationId: 'l', serviceIds: ['s1', 's2'] }],
      });
    });

    it('creates services, steps, payment and the table finder', async () => {
      seating.create.mockResolvedValue({ id: 'p', code: 'abc' });
      const res = await setup.apply(user, {
        placeName: ' Hall ',
        currency: 'ZAR',
        plan: {
          services: [
            { name: 'Dinner', price: 95.5, stages: [{ name: 'Meal' }] },
            { name: 'Bar' },
          ],
          pay: 'arrival',
          seating: { tables: 20, seatsPerTable: 8, title: 'Wedding' },
        },
      });
      expect(res).toEqual({
        locationId: 'l',
        serviceIds: ['s1', 's2'],
        seating: { id: 'p', code: 'abc', kind: 'wedding' },
        missing: [],
      });
      const [tenantId, made] = onboarding.provisionMulti.mock.calls[0] as [
        string,
        { locations: { name: string; services: { basePrice: number }[] }[] },
      ];
      expect(tenantId).toBe('t');
      expect(made.locations[0].name).toBe('Hall');
      expect(made.locations[0].services[0].basePrice).toBe(9550);
      expect(flows.saveStepsForService).toHaveBeenCalledTimes(2);
      expect(prisma.serviceFlow.updateMany).toHaveBeenCalledWith({
        where: { tenantId: 't', serviceId: 's1' },
        data: { paymentTiming: 'CHECKIN' },
      });
      expect(seating.create).toHaveBeenCalledWith(
        user,
        expect.objectContaining({ tables: 20, seats: 8, serviceId: 's1' }),
      );
    });

    it('opens the business and names the part that failed', async () => {
      flows.saveStepsForService.mockRejectedValueOnce(new Error('no'));
      const res = await setup.apply(user, {
        placeName: 'Hall',
        plan: { services: [{ name: 'Visit', stages: [{ name: 'Nurse' }] }] },
      });
      expect(res.missing).toEqual(['the steps of “Visit”']);
    });

    it('gives back what exists when it is pressed twice', async () => {
      prisma.service.count.mockResolvedValue(1);
      prisma.service.findMany.mockResolvedValue([{ id: 'a', locationId: 'l' }]);
      prisma.seatingPlan.findFirst.mockResolvedValue(null);
      const res = await setup.apply(user, { placeName: 'Hall', plan: salon });
      expect(res).toMatchObject({ locationId: 'l', serviceIds: ['a'] });
      expect(onboarding.provisionMulti).not.toHaveBeenCalled();
    });

    it('refuses an empty plan', async () => {
      await expect(
        setup.apply(user, { placeName: 'Hall', plan: { services: [] } }),
      ).rejects.toThrow(BadRequestException);
    });
  });

  it('finds the object in an answer', () => {
    expect(jsonIn('Here: ```json\n{"a":1}\n``` ok')).toEqual({ a: 1 });
    expect(jsonIn('nothing')).toBeNull();
    expect(jsonIn('{"a":')).toBeNull();
    expect(jsonIn('{oops}')).toBeNull();
  });
});
