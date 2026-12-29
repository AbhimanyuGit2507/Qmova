import { findGuests, indexGuests, nearly, plainName } from '../find-guest';

const list = [
  { name: 'Priya Patel', party: 'Patel family' },
  { name: 'Ravi Patel', party: 'Patel family' },
  { name: 'Anaya Shah', party: 'Patel family' },
  { name: 'John Smith', party: 'Smith' },
  { name: 'John Smithers', party: null },
  { name: 'Johan van der Merwe', party: 'Merwe' },
  { name: 'Zoë Müller', party: null },
  { name: 'Siân O’Brien', party: null },
  { name: 'Mr & Mrs Dlamini', party: null },
  { name: 'Nomvula Dlamini', party: null },
  { name: 'प्रिया शर्मा', party: null },
  { name: 'J. Khumalo', party: null },
  { name: 'Al', party: null },
];
const look = (
  guests: { name: string; party?: string | null }[],
  typed: string,
) => findGuests(indexGuests(guests), typed);
const find = (typed: string) => look(list, typed).guests.map((g) => g.name);

describe('finding a guest by what they typed', () => {
  it.each([
    ['Priya Patel', ['Priya Patel']],
    ['  priya   PATEL ', ['Priya Patel']],
    ['patel priya', ['Priya Patel']],
    ['priya', ['Priya Patel']],
    ['pri pat', ['Priya Patel']],
    ['zoe muller', ['Zoë Müller']],
    ['sian obrien', ['Siân O’Brien']],
    ["Siân O'Brien", ['Siân O’Brien']],
    ['प्रिया शर्मा', ['प्रिया शर्मा']],
    ['Mr John Smith', ['John Smith']],
  ])('%s', (typed, expected) => expect(find(typed)).toEqual(expected));

  it('forgives a slip of the thumb', () => {
    expect(find('Pirya Patel')).toEqual(['Priya Patel']);
    expect(find('Jhon Smith')[0]).toBe('John Smith');
    expect(find('Nomvla Dlamni')).toEqual(['Nomvula Dlamini']);
  });

  it('finds long surnames however the spaces are', () => {
    expect(find('johan vandermerwe')).toEqual(['Johan van der Merwe']);
    expect(find('van der merwe')).toEqual(['Johan van der Merwe']);
    expect(
      look([{ name: 'Johan Merwe' }], 'Johan van der Merwe').guests,
    ).toHaveLength(1);
  });

  it('takes an initial for a name, but not on its own', () => {
    expect(find('Jabu Khumalo')).toEqual(['J. Khumalo']);
    expect(find('J Khumalo')).toEqual(['J. Khumalo']);
    expect(find('j')).toEqual([]);
  });

  it('gives everyone with the surname when only that is typed', () => {
    expect(find('patel')).toEqual(['Priya Patel', 'Ravi Patel']);
    expect(find('The Dlamini family')).toEqual(['Mr & Mrs Dlamini']);
  });

  it('falls back to the family when nobody has that name', () => {
    expect(
      look([{ name: 'Anaya Shah', party: 'Patel family' }], 'patel').guests,
    ).toHaveLength(1);
  });

  it('never matches a stranger or an empty box', () => {
    for (const typed of [
      '',
      ' ',
      '.',
      '%',
      'the',
      'Bob',
      'Priya Naidoo',
      'xx',
      "' OR 1=1",
    ])
      expect(find(typed)).toEqual([]);
  });

  it('keeps short names findable', () => expect(find('al')).toEqual(['Al']));

  it('knows a slip from another name', () => {
    expect(nearly('mary', 'mark')).toBe(true);
    expect(nearly('sam', 'pam')).toBe(false);
    expect(nearly('anna', 'hannah')).toBe(false);
    expect(plainName(' Zoë-Ann ')).toBe('zoe ann');
  });

  it('asks first when the name was only close', () => {
    const one = [{ name: 'Mark Jones' }];
    expect(look(one, 'mark jones').sure).toBe(true);
    expect(look(one, 'mark').sure).toBe(true);
    expect(look(one, 'mary jones')).toEqual({ guests: one, sure: false });
  });

  it('counts one slip in a short word and two in a long one', () => {
    for (const [a, b] of [
      ['priya', 'priyaa'],
      ['priya', 'pria'],
      ['priya', 'prlya'],
      ['pirya', 'priya'],
      ['christopher', 'chirstoper'],
      ['venkatesh', 'vankatash'],
    ])
      expect([a, b, nearly(a, b), nearly(b, a)]).toEqual([a, b, true, true]);
    for (const [a, b] of [
      ['priya', 'prayi'],
      ['ann', 'anne'],
      ['christopher', 'christine'],
    ])
      expect([a, b, nearly(a, b), nearly(b, a)]).toEqual([a, b, false, false]);
  });

  it('prefers the exact name over a slip', () => {
    const two = [{ name: 'Mary Jones' }, { name: 'Mark Jones' }];
    expect(look(two, 'mary jones').guests.map((g) => g.name)).toEqual([
      'Mary Jones',
    ]);
  });

  it('looks through a very big wedding in no time', () => {
    const many = indexGuests(
      Array.from({ length: 3000 }, (_, i) => ({
        name: `Guest${i} Surname${i % 400}`,
        party: `Surname${i % 400}`,
      })),
    );
    // The work itself, not the wait for a busy machine.
    const start = process.cpuUsage();
    for (let i = 0; i < 10; i++) findGuests(many, 'guest1500 surnme300');
    const { user, system } = process.cpuUsage(start);
    expect((user + system) / 1000 / 10).toBeLessThan(100);
  });
});
