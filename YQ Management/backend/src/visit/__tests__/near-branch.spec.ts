import { assertNearBranch } from '../near-branch';

const on = { geolocation: { enforceCheckinRadius: true } };
const sandton = { name: 'Sandton', latitude: -26.1076, longitude: 28.0567 };
const atDoor = { latitude: -26.1077, longitude: 28.0568 };
const twoKmOff = { latitude: -26.125, longitude: 28.0567 };

describe('checking in only at the branch', () => {
  it('lets anyone in while the rule is off', () => {
    expect(() => assertNearBranch({}, sandton, twoKmOff)).not.toThrow();
  });

  it('uses 250 metres when the branch has no distance of its own', () => {
    expect(() => assertNearBranch(on, sandton, atDoor)).not.toThrow();
    expect(() => assertNearBranch(on, sandton, twoKmOff)).toThrow(
      /away from Sandton/,
    );
  });

  it('uses the distance of the branch when there is one', () => {
    const wide = { ...sandton, checkinRadiusMeters: 5000 };
    expect(() => assertNearBranch(on, wide, twoKmOff)).not.toThrow();
  });

  it('asks for the location when it is missing', () => {
    expect(() => assertNearBranch(on, sandton)).toThrow(/Location permission/);
  });

  it('cannot measure without a map pin', () => {
    expect(() => assertNearBranch(on, { name: 'Sandton' })).not.toThrow();
  });
});
