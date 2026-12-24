import { CustomerService } from '../customer.service';

function build(existing: object | null) {
  const findMany = jest.fn().mockResolvedValue(existing ? [existing] : []);
  const create = jest.fn().mockResolvedValue({ id: 'new' });
  const svc = Object.create(CustomerService.prototype);
  svc.prisma = { extendedClient: { customer: { findMany, create } } };
  return { svc: svc as CustomerService, findMany, create };
}

describe('CustomerService.create', () => {
  it('reuses the customer with the same name and phone', async () => {
    const { svc, create, findMany } = build({ id: 'c1', name: 'Rita' });
    const res = await svc.create('t1', { name: 'Rita', phone: '+27821234567' });
    expect(res).toEqual({ id: 'c1', name: 'Rita' });
    expect(create).not.toHaveBeenCalled();
    const where = findMany.mock.calls[0][0].where;
    expect(where.tenantId).toBe('t1');
  });

  it('makes a new record for someone else on the same phone', async () => {
    const { svc, create } = build({ id: 'c1', name: 'Rita Naidoo' });
    await svc.create('t1', { name: 'Arjun Naidoo', phone: '+27821234567' });
    expect(create).toHaveBeenCalled();
  });

  it('creates one when nobody matches', async () => {
    const { svc, create } = build(null);
    await svc.create('t1', { name: 'Rita', email: 'r@x.co' });
    expect(create).toHaveBeenCalled();
  });

  it('only reuses a customer the caller can already see', async () => {
    const { svc, findMany } = build(null);
    await svc.create('t1', { name: 'Rita', phone: '+27821234567' }, ['l1']);
    const { AND } = findMany.mock.calls[0][0].where;
    expect(AND[1].OR[0]).toEqual({
      visits: { some: { locationId: { in: ['l1'] } } },
    });
  });

  it('matches a local South African number against its +27 form', async () => {
    const { svc, findMany } = build({ id: 'c1', name: 'Rita' });
    await svc.create('t1', { name: 'Rita', phone: '+27821234567' });
    const [byContact] = findMany.mock.calls[0][0].where.AND;
    expect(byContact.OR[0].phone.in).toContain('0821234567');
  });

  it('never matches on a name alone', async () => {
    const { svc, create, findMany } = build({ id: 'c1', name: 'Rita' });
    await svc.create('t1', { name: 'Rita' });
    expect(findMany).not.toHaveBeenCalled();
    expect(create).toHaveBeenCalled();
  });
});
