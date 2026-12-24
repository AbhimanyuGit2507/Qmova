import { alikeName, sameName } from '@yq/shared';
import { findOrCreatePerson, pickPerson } from '../same-person';

describe('sameName', () => {
  it.each([
    ['Lerato Molefe', 'lerato molefe'],
    ['Lerato', 'Lerato Molefe'],
    ['Khoza Bongani', 'Bongani Khoza'],
    ['Mr Bongani Khoza', 'Bongani Khoza'],
    ['B. Khoza', 'Bongani Khoza'],
    ['Zoë Smit', 'Zoe Smit'],
    ['Lerato Molefe', 'Lerato Dlamini'],
    ['लेराटो मोलेफे', 'लेराटो मोलेफे'],
  ])('%s is %s', (a, b) => expect(sameName(a, b)).toBe(true));

  it.each([
    ['Precious Ndaba', 'Thabo Ndaba'],
    ['Lerato Molefe', 'Bongani Khoza'],
    ['T Ndaba', 'Precious Ndaba'],
  ])('%s is not %s', (a, b) => expect(sameName(a, b)).toBe(false));

  it('suggests a likely typo as a duplicate, not a relative', () => {
    expect(alikeName('Bongani Khoza', 'Bongane Khosa')).toBe(true);
    expect(alikeName('Precious Ndaba', 'Thabo Ndaba')).toBe(false);
  });
});

describe('pickPerson', () => {
  const people = [
    { id: 'child', name: 'Thabo Ndaba' },
    { id: 'mother', name: 'Precious Ndaba' },
    { id: 'unnamed', name: 'WhatsApp User' },
  ];

  it('finds the right one of a family', () => {
    expect(pickPerson(people, 'Precious')).toMatchObject({ id: 'mother' });
  });
  it('names an unnamed record before making another', () => {
    expect(pickPerson(people, 'Sipho Ndaba')).toMatchObject({ id: 'unnamed' });
    expect(pickPerson(people.slice(0, 2), 'Sipho Ndaba')).toBeUndefined();
  });
  it('takes the last one seen when no name was given', () => {
    expect(pickPerson(people, '')).toMatchObject({ id: 'child' });
  });
});

describe('findOrCreatePerson', () => {
  const db = (found: object[]) => ({
    customer: {
      findMany: jest.fn().mockResolvedValue(found),
      create: jest.fn(({ data }) => Promise.resolve({ id: 'new', ...data })),
      update: jest.fn(({ where, data }) =>
        Promise.resolve({ ...where, ...data }),
      ),
    },
  });
  const mother = {
    id: 'mother',
    name: 'Precious Ndaba',
    phone: '27825550302',
    email: null,
  };

  it("gives a child on the mother's phone their own record", async () => {
    const d = db([mother]);
    const person = await findOrCreatePerson(d as any, 't1', {
      name: 'Thabo Ndaba',
      phone: '+27825550302',
    });
    expect(person).toMatchObject({ id: 'new', name: 'Thabo Ndaba' });
    expect(d.customer.findMany.mock.calls[0][0].where).toMatchObject({
      tenantId: 't1',
      erasedAt: null,
    });
  });

  it('reuses the record of a returning customer and adds a new email', async () => {
    const d = db([mother]);
    const person = await findOrCreatePerson(d as any, 't1', {
      name: 'Precious Ndaba',
      phone: '+27825550302',
      email: 'P@Lab.test',
    });
    expect(person).toMatchObject({ id: 'mother', email: 'p@lab.test' });
    expect(d.customer.create).not.toHaveBeenCalled();
  });

  it('never matches on a name alone', async () => {
    const d = db([mother]);
    await findOrCreatePerson(d as any, 't1', { name: 'Precious Ndaba' });
    expect(d.customer.findMany).not.toHaveBeenCalled();
    expect(d.customer.create).toHaveBeenCalled();
  });
});
