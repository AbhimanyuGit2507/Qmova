import { CustomerService } from '../customer.service';

function build(existing: object | null) {
  const findFirst = jest.fn().mockResolvedValue(existing);
  const create = jest.fn().mockResolvedValue({ id: 'new' });
  const svc = Object.create(CustomerService.prototype);
  svc.prisma = { extendedClient: { customer: { findFirst, create } } };
  return { svc: svc as CustomerService, findFirst, create };
}

describe('CustomerService.create', () => {
  it('reuses the customer with the same name and phone', async () => {
    const { svc, create, findFirst } = build({ id: 'c1' });
    const res = await svc.create('t1', { name: 'Rita', phone: '+27821234567' });
    expect(res).toEqual({ id: 'c1' });
    expect(create).not.toHaveBeenCalled();
    const where = findFirst.mock.calls[0][0].where;
    expect(where.tenantId).toBe('t1');
    expect(where.name).toEqual({ equals: 'Rita', mode: 'insensitive' });
  });

  it('creates one when nobody matches', async () => {
    const { svc, create } = build(null);
    await svc.create('t1', { name: 'Rita', email: 'r@x.co' });
    expect(create).toHaveBeenCalled();
  });

  it('only reuses a customer the caller can already see', async () => {
    const { svc, findFirst } = build(null);
    await svc.create('t1', { name: 'Rita', phone: '+27821234567' }, ['l1']);
    const { AND } = findFirst.mock.calls[0][0].where;
    expect(AND[1].OR[0]).toEqual({
      visits: { some: { locationId: { in: ['l1'] } } },
    });
  });

  it('matches a local South African number against its +27 form', async () => {
    const { svc, findFirst } = build({ id: 'c1' });
    await svc.create('t1', { name: 'Rita', phone: '+27821234567' });
    const [byContact] = findFirst.mock.calls[0][0].where.AND;
    expect(byContact.OR[0].phone.in).toContain('0821234567');
  });

  it('never matches on a name alone', async () => {
    const { svc, create, findFirst } = build({ id: 'c1' });
    await svc.create('t1', { name: 'Rita' });
    expect(findFirst).not.toHaveBeenCalled();
    expect(create).toHaveBeenCalled();
  });
});
