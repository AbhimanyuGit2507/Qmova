import { toUserId } from '../actor-id';

describe('toUserId', () => {
  it('maps sentinels and empties to null', () => {
    expect(toUserId('CUSTOMER')).toBeNull();
    expect(toUserId('SYSTEM')).toBeNull();
    expect(toUserId('')).toBeNull();
    expect(toUserId(null)).toBeNull();
    expect(toUserId(undefined)).toBeNull();
  });
  it('passes real ids through', () => {
    expect(toUserId('u1')).toBe('u1');
  });
});
