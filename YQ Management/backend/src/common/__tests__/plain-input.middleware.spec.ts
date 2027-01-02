import {
  carriesDatabaseCommands,
  PlainInputMiddleware,
} from '../middleware/plain-input.middleware';

describe('only plain data comes in', () => {
  it.each([
    [{ owner: { update: { name: 'x' } } }],
    [{ a: { b: [{ c: { updateMany: { where: {}, data: {} } } }] } }],
    [{ services: { connect: [{ id: 's1' }] } }],
    [{ services: { set: [{ id: 's1' }] } }],
    [{ location: { create: { name: 'x' } } }],
    [{ delete: { id: 'x' } }],
    [{ code: { not: '' } }],
    [{ bookings: [{ serviceId: { not: '' } }] }],
    [{ otp: { contains: '1', mode: 'insensitive' } }],
    [[{ x: { upsert: { where: {} } } }]],
  ])('refuses %j', (body) => {
    expect(carriesDatabaseCommands(body)).toBe(true);
  });

  it.each([
    [undefined],
    [null],
    ['text'],
    [{ name: 'Rita', notes: 'please update my details' }],
    [{ permissions: { customers: { create: true, update: false } } }],
    [{ theme: { mode: 'dark' } }],
    [{ set: 'dinner plates', delete: true }],
    [{ tags: { set: ['a', 'b'] } }],
    [{ rule: { field: 'total', gt: 5 } }],
  ])('lets %j through', (body) => {
    expect(carriesDatabaseCommands(body)).toBe(false);
  });

  it('refuses something nested without end', () => {
    let body: Record<string, unknown> = {};
    for (let i = 0; i < 5_000; i++) body = { a: body };
    expect(carriesDatabaseCommands(body)).toBe(true);
  });

  it('leaves the messages of providers alone', () => {
    const next = jest.fn();
    const body = { data: { update: { status: 'READ' } } };
    const ask = (path: string) =>
      new PlainInputMiddleware().use(
        { path, body, query: {} } as never,
        {} as never,
        next,
      );
    ask('/whatsapp/webhook');
    ask('/payments/stripe-webhook');
    expect(next).toHaveBeenCalledTimes(2);
    expect(() => ask('/customers/c1')).toThrow('could not be read');
    expect(() => ask('/webhooks/w1')).toThrow('could not be read');
  });
});
