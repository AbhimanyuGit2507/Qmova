import { normalizePriceBook, resolvePlanPrice } from '../plan-prices';

describe('normalizePriceBook', () => {
  it('upper-cases codes and defaults the annual price', () => {
    expect(
      normalizePriceBook([
        { currency: 'usd', monthlyPrice: 2900 },
        { currency: 'GBP', monthlyPrice: 2400, annualPrice: 24000 },
      ]),
    ).toEqual([
      { currency: 'USD', monthlyPrice: 2900, annualPrice: 0 },
      { currency: 'GBP', monthlyPrice: 2400, annualPrice: 24000 },
    ]);
  });

  it.each([
    ['not a list', {}],
    ['bad code', [{ currency: 'DOLLARS', monthlyPrice: 1 }]],
    ['missing monthly', [{ currency: 'USD' }]],
    ['fractional amount', [{ currency: 'USD', monthlyPrice: 9.5 }]],
    ['negative amount', [{ currency: 'USD', monthlyPrice: -1 }]],
    [
      'duplicate currency',
      [
        { currency: 'USD', monthlyPrice: 1 },
        { currency: 'usd', monthlyPrice: 2 },
      ],
    ],
  ])('rejects %s', (_label, input) => {
    expect(() => normalizePriceBook(input)).toThrow();
  });
});

describe('resolvePlanPrice', () => {
  const plan = { price: 49900, annualPrice: 499000, currency: 'ZAR' };
  const book = [{ currency: 'USD', monthlyPrice: 2900, annualPrice: 29000 }];

  it('uses the price book when the currency is listed', () => {
    expect(resolvePlanPrice(plan, book, 'usd')).toEqual({
      currency: 'USD',
      price: 2900,
      annualPrice: 29000,
    });
  });

  it('falls back to the plan price for other or missing currencies', () => {
    const fallback = { currency: 'ZAR', price: 49900, annualPrice: 499000 };
    expect(resolvePlanPrice(plan, book, 'GBP')).toEqual(fallback);
    expect(resolvePlanPrice(plan, book)).toEqual(fallback);
  });
});
