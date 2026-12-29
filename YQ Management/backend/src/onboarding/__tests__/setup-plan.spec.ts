import {
  readSetupPlan,
  SETUP_LIMITS,
  setupChanges,
  type SetupPlan,
} from '@yq/shared';
import { plainToInstance } from 'class-transformer';
import { validateSync } from 'class-validator';
import { BUSINESS_CATALOG } from '../../service-flow/business-catalog';
import { SaveStepsDto } from '../../service-flow/dto/save-steps.dto';
import { fieldsOf, stepsOf, turnsOf } from '../setup/plan-steps';
import {
  CALLED_TYPES,
  planFromTemplate,
  planFromWords,
} from '../setup/template-plan';

const plan = (over: object): SetupPlan =>
  readSetupPlan({ services: [{ name: 'Haircut' }], ...over })!;

describe('reading a set-up', () => {
  it('is nothing without a service', () => {
    for (const value of [
      null,
      'x',
      [],
      {},
      { services: [] },
      { services: [{ name: ' ' }, null, 3] },
      { services: 'Haircut' },
    ])
      expect(readSetupPlan(value)).toBeNull();
  });

  it('fills in what is missing with something that works', () => {
    expect(plan({})).toEqual({
      businessType: '',
      summary: '',
      services: [
        {
          name: 'Haircut',
          about: '',
          minutes: 30,
          price: null,
          book: true,
          walkIn: true,
          party: false,
          spots: 1,
          questions: [],
          stages: [],
        },
      ],
      pay: 'none',
      seating: null,
      welcome: { title: '', message: '' },
      hours: null,
    });
  });

  it('keeps every number and text within its limits', () => {
    const { services } = plan({
      services: [
        {
          name: 'x'.repeat(500),
          minutes: 99999,
          price: -5,
          spots: 0,
          stages: [
            {
              name: 'Drinks',
              kind: 'collect',
              unit: 'drink',
              count: 1e9,
              minutes: 'abc',
            },
            { name: 'Photo', kind: 'collect', count: 1 },
          ],
        },
        { name: 'Free', price: 0, minutes: null },
        { name: 'Cut', price: 'R 1,250.50', minutes: '45' },
      ],
    });
    expect(services[0]).toMatchObject({ minutes: 1440, price: null, spots: 1 });
    expect(services[0].name).toHaveLength(SETUP_LIMITS.name);
    expect(services[0].stages[0]).toMatchObject({ count: 99, minutes: 5 });
    // Nothing is named to hand over, so this is a normal step.
    expect(services[0].stages[1].kind).toBe('help');
    expect(services[1]).toMatchObject({ price: null, minutes: 30 });
    expect(services[2]).toMatchObject({ price: 1250.5, minutes: 45 });
  });

  it('takes out markup and cuts long text at a word', () => {
    const { summary } = plan({
      summary: `**Hello** <img src=x onerror=alert(1)> — ${'word '.repeat(100)}`,
    });
    expect(summary).not.toMatch(/[<>*]|—/);
    expect(summary.length).toBeLessThanOrEqual(300);
    expect(summary).toMatch(/word$/);
  });

  it('leaves out arriving, leaving and paying, which every visit has', () => {
    const { services } = plan({
      services: [
        {
          name: 'Visit',
          stages: [
            { name: 'Check-in' },
            { name: 'Doctor' },
            { name: 'doctor' },
            { name: 'Payment' },
            { name: 'Check out' },
            { name: 'Pay deposit office' },
          ],
        },
      ],
    });
    expect(services[0].stages.map((s) => s.name)).toEqual([
      'Doctor',
      'Pay deposit office',
    ]);
  });

  it('turns a form without questions and a menu without items into a normal step', () => {
    const [form, menu, real] = plan({
      services: [
        {
          name: 'Visit',
          stages: [
            { name: 'Your details', kind: 'form' },
            { name: 'Order', kind: 'order', items: [{ price: 5 }] },
            {
              name: 'Health form',
              kind: 'form',
              questions: [
                { ask: 'Allergies?', kind: 'choice', options: ['Yes'] },
                {
                  ask: 'Blood type',
                  kind: 'choice',
                  options: ['A', 'B', 'B', 3],
                },
              ],
            },
          ],
        },
      ],
    }).services[0].stages;
    expect([form.kind, menu.kind, real.kind]).toEqual(['help', 'help', 'form']);
    expect(real.questions).toEqual([
      { ask: 'Allergies?', kind: 'text', options: [], must: false },
      {
        ask: 'Blood type',
        kind: 'choice',
        options: ['A', 'B', '3'],
        must: false,
      },
    ]);
  });

  it('never leaves a service that nobody can join', () => {
    expect(
      plan({ services: [{ name: 'A', book: false, walkIn: false }] })
        .services[0],
    ).toMatchObject({ book: false, walkIn: true });
  });

  it('reads opening hours as people write them', () => {
    const { hours } = plan({
      hours: {
        monday: '8:00-12:00, 13:00-17:30',
        tuesday: '09:00 – 17:00',
        sunday: 'closed',
        someday: '09:00-10:00',
      },
    });
    expect(hours!.monday).toEqual([
      { start: '08:00', end: '12:00' },
      { start: '13:00', end: '17:30' },
    ]);
    expect(hours!.tuesday).toEqual([{ start: '09:00', end: '17:00' }]);
    expect(hours!.sunday).toEqual([]);
    expect(plan({ hours: { monday: 'closed' } }).hours).toBeNull();
    // As saved, and back again.
    expect(plan({ hours }).hours).toEqual(hours);
  });

  it('reads its own result to the same thing', () => {
    for (const type of BUSINESS_CATALOG.flatMap((i) => i.subTypes)) {
      const made = planFromTemplate(type.key)!;
      expect(readSetupPlan(JSON.parse(JSON.stringify(made)))).toEqual(made);
    }
  });
});

describe('what changed', () => {
  const before = plan({
    services: [
      {
        name: 'Visit',
        stages: [{ name: 'Nurse' }, { name: 'Doctor' }, { name: 'Medicine' }],
      },
      { name: 'Vaccination' },
    ],
  });
  it('says nothing when nothing did', () => {
    expect(setupChanges(before, before)).toEqual([]);
  });
  it('names each change', () => {
    const after = plan({
      services: [
        {
          name: 'Visit',
          minutes: 45,
          price: 350,
          stages: [
            { name: 'Doctor' },
            { name: 'Nurse', customer: 'Room 2' },
            { name: 'Lab' },
          ],
        },
        { name: 'Blood test' },
      ],
      pay: 'arrival',
      seating: { tables: 5 },
    });
    expect(setupChanges(before, after)).toEqual([
      'Took out “Vaccination”',
      'Visit: 45 minutes, price 350',
      'Visit: took out the step “Medicine”',
      'Visit: changed the step “Nurse”',
      'Visit: added the step “Lab”',
      'Visit: changed the order of the steps',
      'Added “Blood test”',
      'Customers pay when they arrive',
      'Added the table finder',
    ]);
  });
});

describe('ready-made set-ups', () => {
  it('there is one for every kind of business, and its steps can be saved', () => {
    for (const type of BUSINESS_CATALOG.flatMap((i) => i.subTypes)) {
      const made = planFromTemplate(type.key)!;
      expect(made.services.map((s) => s.name)).toEqual(
        type.services.map((s) => s.name),
      );
      made.services.forEach((s, i) =>
        expect(s.stages.map((x) => x.name)).toEqual(
          expect.arrayContaining(type.services[i].stages ?? []),
        ),
      );
      for (const s of made.services) {
        const dto = plainToInstance(SaveStepsDto, {
          steps: stepsOf(s, 'ZAR'),
          transitions: [],
        });
        expect(
          validateSync(dto, { whitelist: true, forbidNonWhitelisted: true }),
        ).toEqual([]);
      }
    }
    expect(planFromTemplate('nope')).toBeNull();
  });

  it.each([
    [
      'We are a dentist, people come for a cleaning or a root canal',
      'dental_clinic',
    ],
    [
      'wedding guests scan a banner and find which table they sit at',
      'wedding_seating',
    ],
    ['Barbershop with haircuts and beard trims', 'barbershop'],
    ['car wash, wash and vacuum', 'car_wash'],
    ['we fix phones and laptops, device repairs', 'device_repair'],
  ])('finds the closest one: %s', (words, key) => {
    expect(planFromWords(words)?.businessType).toBe(key);
  });

  it('does not guess from nothing', () => {
    expect(planFromWords('hello')).toBeNull();
    expect(planFromWords('')).toBeNull();
  });
});

describe('steps the way they are saved', () => {
  it('each kind becomes the right stage', () => {
    const [service] = plan({
      services: [
        {
          name: 'Dinner',
          stages: [
            { name: 'Host', kind: 'help', where: 'Front desk' },
            {
              name: 'Drinks',
              kind: 'collect',
              count: 2,
              unit: 'drink',
              scan: true,
            },
            { name: 'Rest', kind: 'wait', minutes: 15 },
            {
              name: 'Diet',
              kind: 'form',
              questions: [{ ask: 'Allergies?', must: true }],
            },
            {
              name: 'Menu',
              kind: 'order',
              items: [{ name: 'Fish', price: 95.5 }, { name: 'Water' }],
            },
          ],
        },
      ],
    }).services;
    expect(stepsOf(service, 'ZAR')).toMatchObject([
      {
        type: 'SERVICE',
        trigger: 'MANUAL_STAFF',
        locationDescription: 'Front desk',
      },
      {
        type: 'COLLECTION',
        entitlementFixed: 2,
        entitlementUnit: 'drink',
        requiresQrScan: true,
        allowPartialRedemption: true,
      },
      { type: 'WAITING_PERIOD', trigger: 'AUTOMATIC', expectedDuration: 15 },
      {
        type: 'FORM',
        trigger: 'MANUAL_CUSTOMER',
        formConfig: { fields: [{ label: 'Allergies?', required: true }] },
      },
      {
        type: 'ORDER',
        orderShowPrices: true,
        orderItems: [
          { name: 'Fish', price: 9550, currency: 'ZAR' },
          { name: 'Water', price: 0 },
        ],
      },
    ]);
  });
  it('questions become fields', () => {
    expect(
      fieldsOf([
        { ask: 'Size', kind: 'choice', options: ['S', 'M'], must: true },
      ]),
    ).toEqual([
      {
        id: 'q1',
        name: 'q1',
        type: 'dropdown',
        label: 'Size',
        required: true,
        system: false,
        options: ['S', 'M'],
      },
    ]);
  });
});

describe('results that change what comes next', () => {
  const garage = {
    name: 'Repair',
    stages: [
      {
        name: 'Quote',
        who: 'Mechanic',
        results: [
          { name: 'Approved' },
          { name: 'Declined', to: 'collection' },
          { name: 'No answer', to: 'END' },
          { name: 'Odd', to: 'Nowhere' },
          { name: 'Again', to: 'Quote' },
        ],
      },
      { name: 'Repair' },
      { name: 'Collection' },
      { name: 'Wait', kind: 'wait', results: [{ name: 'a' }, { name: 'b' }] },
      { name: 'One', results: [{ name: 'Only' }] },
    ],
  };
  it('lead to a step that exists, the end, or the next one', () => {
    const [service] = plan({ services: [garage] }).services;
    expect(service.stages[0].results.map((r) => r.to)).toEqual([
      '',
      'Collection',
      'end',
      '',
      '',
    ]);
    expect(service.stages[3].results).toEqual([]);
    expect(service.stages[4].results).toEqual([]);
  });
  it('are saved as connections', () => {
    const [service] = plan({ services: [garage] }).services;
    expect(stepsOf(service, 'ZAR')[0]).toMatchObject({
      allowedStaffRoles: ['Mechanic'],
      outcomeOptions: ['Approved', 'Declined', 'No answer', 'Odd', 'Again'],
    });
    expect(turnsOf(service)).toEqual([
      {
        from: 'stage-1',
        to: 'stage-3',
        condition: { outcome: 'Declined' },
        label: 'Declined',
      },
      {
        from: 'stage-1',
        to: null,
        condition: { outcome: 'No answer' },
        label: 'No answer',
      },
    ]);
  });
  it('come along with a ready-made set-up', () => {
    const made = planFromTemplate('auto_repair_shop')!;
    expect(made.services.flatMap((s) => turnsOf(s)).length).toBeGreaterThan(0);
  });
});

describe('what models often get wrong', () => {
  it('uses the party size box instead of a question about it', () => {
    const { services } = plan({
      services: [
        {
          name: 'Dining',
          questions: [
            { ask: 'How many people?', kind: 'number' },
            { ask: 'Any allergies?', kind: 'text' },
          ],
        },
      ],
    });
    expect(services[0].party).toBe(true);
    expect(services[0].questions.map((q) => q.ask)).toEqual(['Any allergies?']);
  });

  it('tells people what to bring instead of asking it', () => {
    const { services } = plan({
      services: [
        {
          name: 'Passport',
          about: 'Apply for a passport.',
          questions: [
            { ask: 'Bring old ID and two photos?' },
            { ask: 'How many people live in your home?' },
          ],
        },
      ],
    });
    expect(services[0]).toMatchObject({
      about: 'Apply for a passport. Bring old ID and two photos.',
      party: false,
    });
    expect(services[0].questions.map((q) => q.ask)).toEqual([
      'How many people live in your home?',
    ]);
  });

  it('keeps a door at an event that only has tables', () => {
    const { services, seating } = plan({
      services: [],
      seating: { tables: 30, seatsPerTable: 10 },
    });
    expect(seating).toMatchObject({ tables: 30, seats: 10 });
    expect(services).toMatchObject([
      { name: 'Guest arrival', book: false, walkIn: true, stages: [] },
    ]);
  });
});

describe('the closest ready-made set-up', () => {
  it.each([
    ['I am a dentist with one chair', 'dental_clinic'],
    ['We service cars and change tyres', 'auto_repair_shop'],
    ['people book haircuts and braids', 'hair_salon'],
    ['yoga classes for 12 people', 'gym_fitness_center'],
    ['ID, passport and birth certificates', 'civic_services'],
    ['a wedding at a restaurant', 'wedding_seating'],
    ['vaccination at a school hall', 'general_practice'],
    ['food truck', 'food_truck'],
  ])('%s', (words, type) => {
    expect(planFromWords(words)?.businessType).toBe(type);
  });

  it('gives nothing when the words name no business', () => {
    expect(planFromWords('hello there')).toBeNull();
    expect(planFromWords('dog grooming from home')).toBeNull();
  });

  it('names only set-ups that exist', () => {
    // A renamed type would silently lead nowhere.
    for (const key of CALLED_TYPES)
      expect(planFromTemplate(key)).not.toBeNull();
  });
});
