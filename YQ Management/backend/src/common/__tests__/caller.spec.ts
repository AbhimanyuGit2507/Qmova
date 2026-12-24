import * as jwt from 'jsonwebtoken';
import { callerOf } from '../caller';

const SECRET = 'a-test-secret-that-is-long-enough-000000';
const call = (over: object = {}) =>
  callerOf({ ip: '10.0.0.1', method: 'GET', headers: {}, ...over } as any);

describe('who a request counts against', () => {
  const before = process.env.JWT_SECRET;
  beforeAll(() => (process.env.JWT_SECRET = SECRET));
  afterAll(() => (process.env.JWT_SECRET = before));

  it('counts two people at one address apart', () => {
    const as = (sub: string) =>
      call({ cookies: { token: jwt.sign({ sub }, SECRET) } }).id;
    expect(as('thandi')).toBe('person:thandi');
    expect(as('sipho')).not.toBe(as('thandi'));
  });

  it('counts a made-up or expired token against the address', () => {
    for (const token of [
      jwt.sign({ sub: 'x' }, 'another-secret'),
      jwt.sign({ sub: 'x' }, SECRET, { expiresIn: -1 }),
      jwt.sign({ sub: 'x' }, '', { algorithm: 'none' }),
      'junk',
    ]) {
      expect(call({ headers: { authorization: `Bearer ${token}` } }).id).toBe(
        '10.0.0.1',
      );
    }
  });

  it('lets a full waiting room read, and stays strict about changes', () => {
    expect(call().perMinute).toBe(600);
    expect(call({ method: 'POST' }).perMinute).toBe(100);
  });
});
