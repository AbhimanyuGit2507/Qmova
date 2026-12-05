import {
  computePlatformFee,
  prorateFee,
  validateTakeRateConfig,
} from '../take-rate';

describe('computePlatformFee', () => {
  it('applies bps only, rounding half up', () => {
    // 2.5% of 1001 = 25.025 -> 25 ; of 1020 = 25.5 -> 26
    expect(computePlatformFee(1001, { bps: 250, fixedMinor: 0 }).fee).toBe(25);
    expect(computePlatformFee(1020, { bps: 250, fixedMinor: 0 }).fee).toBe(26);
  });

  it('adds the fixed part after rounding the percentage', () => {
    const r = computePlatformFee(10_000, { bps: 100, fixedMinor: 50 });
    expect(r).toEqual({ fee: 150, net: 9_850 });
  });

  it('caps the total fee', () => {
    const r = computePlatformFee(1_000_000, {
      bps: 500,
      fixedMinor: 100,
      capMinor: 2_000,
    });
    expect(r.fee).toBe(2_000);
    expect(r.net).toBe(998_000);
  });

  it('never takes more than the payment', () => {
    expect(computePlatformFee(30, { bps: 0, fixedMinor: 100 })).toEqual({
      fee: 30,
      net: 0,
    });
  });

  it('zero config and zero amount give zero fee', () => {
    expect(computePlatformFee(5000, { bps: 0, fixedMinor: 0 }).fee).toBe(0);
    expect(computePlatformFee(0, { bps: 300, fixedMinor: 0 }).fee).toBe(0);
  });

  it('rejects non-integer or out-of-range input', () => {
    expect(() => computePlatformFee(10.5, { bps: 1, fixedMinor: 0 })).toThrow(
      RangeError,
    );
    expect(() => computePlatformFee(-1, { bps: 1, fixedMinor: 0 })).toThrow();
    expect(() =>
      validateTakeRateConfig({ bps: 5001, fixedMinor: 0 }),
    ).toThrow();
    expect(() => validateTakeRateConfig({ bps: 1.5, fixedMinor: 0 })).toThrow();
    expect(() =>
      validateTakeRateConfig({ bps: 1, fixedMinor: 0, capMinor: -1 }),
    ).toThrow();
  });
});

describe('prorateFee', () => {
  it('splits a payment fee between parts without exceeding it', () => {
    expect(prorateFee(100, 500, 1000)).toBe(50);
    expect(prorateFee(100, 333, 1000)).toBe(33);
    expect(prorateFee(100, 1000, 1000)).toBe(100);
    expect(prorateFee(100, 2000, 1000)).toBe(100);
    expect(prorateFee(0, 5, 10)).toBe(0);
  });
});
