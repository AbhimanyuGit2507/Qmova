import { assertMayChange } from '../branch-scope.util';

const north = {
  role: 'MANAGER',
  allowedLocationIds: ['north'],
} as Parameters<typeof assertMayChange>[0];

describe('changing something that has a branch, or is shared by all', () => {
  it('leaves shared things to people who work at every branch', () => {
    expect(() => assertMayChange(north, { locationId: null })).toThrow(
      'This is used at every location. Ask an owner or admin to change it.',
    );
    expect(() =>
      assertMayChange({ role: 'OWNER' }, { locationId: null }),
    ).not.toThrow();
  });

  it('lets people change what belongs to their own branch only', () => {
    expect(() => assertMayChange(north, { locationId: 'north' })).not.toThrow();
    expect(() => assertMayChange(north, { locationId: 'south' })).toThrow();
  });
});
