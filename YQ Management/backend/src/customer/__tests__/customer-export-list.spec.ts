import { CustomerCrmService } from '../customer-crm.service';

const person = (n: number, over = {}) => ({
  id: `c${String(n).padStart(5, '0')}`,
  name: `Person ${n}`,
  phone: null,
  email: null,
  preferredLanguage: 'en',
  isVip: false,
  createdAt: new Date('2026-01-02T10:00:00Z'),
  _count: { visits: 0 },
  visits: [],
  ...over,
});

function setup(...pages: unknown[][]) {
  const findMany = jest.fn();
  for (const p of pages) findMany.mockResolvedValueOnce(p);
  const audit = { log: jest.fn() };
  const crm = new CustomerCrmService(
    { extendedClient: { customer: { findMany } } } as never,
    audit as never,
    {} as never,
  );
  return { crm, findMany, audit };
}

describe('the customer list as a file', () => {
  it('reads one business, leaves out erased people and writes who took it', async () => {
    const { crm, findMany, audit } = setup([
      person(1, {
        name: '=1+1',
        phone: '+27825550101',
        _count: { visits: 3 },
        visits: [{ createdAt: new Date('2026-05-06T10:00:00Z') }],
      }),
    ]);
    const lines = (await crm.exportList('t1', 'u1')).split('\r\n');
    expect(findMany.mock.calls[0][0].where).toMatchObject({
      tenantId: 't1',
      erasedAt: null,
    });
    expect(lines[1]).toBe("'=1+1,+27825550101,,en,,3,2026-05-06,2026-01-02");
    expect(audit.log.mock.calls[0].slice(0, 4)).toEqual([
      'u1',
      't1',
      null,
      'CUSTOMER_EXPORT',
    ]);
  });

  it('reads on until the last page', async () => {
    const full = Array.from({ length: 1000 }, (_, i) => person(i));
    const { crm, findMany } = setup(full, [person(1000)]);
    const lines = (await crm.exportList('t1', 'u1')).split('\r\n');
    expect(lines).toHaveLength(1002);
    expect(findMany.mock.calls[1][0]).toMatchObject({
      cursor: { id: 'c00999' },
      skip: 1,
    });
  });

  it('keeps to the branches of the person who asks', async () => {
    const { crm, findMany } = setup([]);
    await crm.exportList('t1', 'u1', ['north']);
    const { where, select } = findMany.mock.calls[0][0];
    expect(where.OR).toHaveLength(3);
    expect(select.visits.where).toEqual({ locationId: { in: ['north'] } });
  });
});
