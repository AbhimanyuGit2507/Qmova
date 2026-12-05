import {
  computeCancellationFee,
  computeDeposit,
  FeePolicy,
  normalizeCurrency,
  percentOf,
} from '../fee-calculator';

const start = new Date('2026-03-10T10:00:00Z');
const hoursBefore = (h: number) => new Date(start.getTime() - h * 3_600_000);

const policy = (over: Partial<FeePolicy> = {}): FeePolicy => ({
  freeCancelWindowHours: 24,
  lateCancelFeeType: 'PERCENT',
  lateCancelFeeValue: 50,
  noShowFeeType: 'PERCENT',
  noShowFeeValue: 100,
  depositPercent: 20,
  ...over,
});

const cancel = (
  at: Date,
  over: Partial<Parameters<typeof computeCancellationFee>[0]> = {},
) =>
  computeCancellationFee({
    event: 'CANCEL',
    scheduledStart: start,
    occurredAt: at,
    price: 10_000,
    currency: 'ZAR',
    policy: policy(),
    ...over,
  });

describe('computeCancellationFee', () => {
  describe('cancellation window', () => {
    it('is free well before the window', () => {
      expect(cancel(hoursBefore(72))).toMatchObject({
        applies: false,
        amount: 0,
      });
    });

    it('is free exactly on the window boundary', () => {
      expect(cancel(hoursBefore(24)).applies).toBe(false);
    });

    it('charges one minute inside the window', () => {
      const r = cancel(new Date(hoursBefore(24).getTime() + 60_000));
      expect(r).toMatchObject({
        applies: true,
        kind: 'CANCELLATION_FEE',
        amount: 5_000,
      });
    });

    it('charges when cancelled after the start time', () => {
      const r = cancel(new Date(start.getTime() + 30 * 60_000));
      expect(r.applies).toBe(true);
      expect(r.reason).toContain('after the start time');
    });

    it('charges when cancelled exactly at the start time', () => {
      expect(cancel(start).applies).toBe(true);
    });

    it('treats a zero-hour window as free until the start', () => {
      const p = policy({ freeCancelWindowHours: 0 });
      expect(cancel(hoursBefore(0.01), { policy: p }).applies).toBe(false);
      expect(cancel(start, { policy: p }).applies).toBe(false);
      expect(cancel(new Date(start.getTime() + 1), { policy: p }).applies).toBe(
        true,
      );
    });
  });

  describe('percent fees and rounding', () => {
    it('rounds half up', () => {
      // 25% of 1_002 = 250.5 -> 251
      const r = cancel(hoursBefore(1), {
        price: 1_002,
        policy: policy({ lateCancelFeeValue: 25 }),
      });
      expect(r.amount).toBe(251);
    });

    it('rounds down below half', () => {
      // 33% of 1_001 = 330.33 -> 330
      const r = cancel(hoursBefore(1), {
        price: 1_001,
        policy: policy({ lateCancelFeeValue: 33 }),
      });
      expect(r.amount).toBe(330);
    });

    it('returns an integer for awkward amounts', () => {
      const r = cancel(hoursBefore(1), {
        price: 9_999,
        policy: policy({ lateCancelFeeValue: 15 }),
      });
      expect(Number.isInteger(r.amount)).toBe(true);
      expect(r.amount).toBe(1_500);
    });

    it('charges the full price at 100 percent', () => {
      const r = cancel(hoursBefore(1), {
        policy: policy({ lateCancelFeeValue: 100 }),
      });
      expect(r.amount).toBe(10_000);
    });

    it('rejects a percent above 100', () => {
      expect(() =>
        cancel(hoursBefore(1), { policy: policy({ lateCancelFeeValue: 101 }) }),
      ).toThrow(RangeError);
    });
  });

  describe('fixed fees', () => {
    const fixed = (value: number) =>
      policy({ lateCancelFeeType: 'FIXED', lateCancelFeeValue: value });

    it('charges the fixed amount', () => {
      expect(cancel(hoursBefore(2), { policy: fixed(2_500) }).amount).toBe(
        2_500,
      );
    });

    it('never exceeds the price of a paid booking', () => {
      expect(cancel(hoursBefore(2), { policy: fixed(50_000) }).amount).toBe(
        10_000,
      );
    });

    it('still applies to a free service', () => {
      const r = cancel(hoursBefore(2), { price: 0, policy: fixed(2_500) });
      expect(r).toMatchObject({ applies: true, amount: 2_500 });
    });
  });

  describe('zero price and missing price', () => {
    it('percent of a zero price is no fee', () => {
      const r = cancel(hoursBefore(1), { price: 0 });
      expect(r).toMatchObject({ applies: false, amount: 0 });
    });

    it('null price is treated as zero', () => {
      expect(cancel(hoursBefore(1), { price: null }).applies).toBe(false);
    });

    it('a zero fee value is no fee even inside the window', () => {
      const r = cancel(hoursBefore(1), {
        policy: policy({ lateCancelFeeValue: 0 }),
      });
      expect(r.applies).toBe(false);
    });
  });

  describe('no-show', () => {
    const noShow = (
      over: Partial<Parameters<typeof computeCancellationFee>[0]> = {},
    ) =>
      computeCancellationFee({
        event: 'NO_SHOW',
        scheduledStart: start,
        occurredAt: new Date(start.getTime() + 3_600_000),
        price: 10_000,
        currency: 'ZAR',
        policy: policy(),
        ...over,
      });

    it('charges the no-show percent and ignores the window', () => {
      expect(noShow()).toMatchObject({
        applies: true,
        kind: 'NO_SHOW_FEE',
        amount: 10_000,
      });
    });

    it('supports a fixed no-show fee', () => {
      const r = noShow({
        policy: policy({ noShowFeeType: 'FIXED', noShowFeeValue: 3_000 }),
      });
      expect(r.amount).toBe(3_000);
    });

    it('records nothing when the no-show fee is zero', () => {
      const r = noShow({ policy: policy({ noShowFeeValue: 0 }) });
      expect(r.applies).toBe(false);
    });
  });

  describe('currency and input validation', () => {
    it('normalises the currency code', () => {
      expect(cancel(hoursBefore(1), { currency: ' usd ' }).currency).toBe(
        'USD',
      );
    });

    it('rejects an invalid currency code', () => {
      expect(() => normalizeCurrency('RAND')).toThrow(RangeError);
      expect(() => normalizeCurrency('')).toThrow(RangeError);
    });

    it('rejects a negative or fractional price', () => {
      expect(() => cancel(hoursBefore(1), { price: -1 })).toThrow(RangeError);
      expect(() => cancel(hoursBefore(1), { price: 10.5 })).toThrow(RangeError);
    });
  });
});

describe('computeDeposit / percentOf', () => {
  it('computes the deposit and rounds half up', () => {
    expect(computeDeposit(10_000, 20)).toBe(2_000);
    expect(computeDeposit(1_002, 25)).toBe(251);
  });

  it('is zero for a free service or a zero percent', () => {
    expect(computeDeposit(0, 50)).toBe(0);
    expect(computeDeposit(null, 50)).toBe(0);
    expect(computeDeposit(10_000, 0)).toBe(0);
  });

  it('percentOf rejects invalid input', () => {
    expect(() => percentOf(100, -1)).toThrow(RangeError);
    expect(() => percentOf(1.5, 10)).toThrow(RangeError);
  });
});
