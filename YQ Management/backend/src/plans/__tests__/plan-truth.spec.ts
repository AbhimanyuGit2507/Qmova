import {
  DEFAULT_PLAN_CATALOG,
  DEFAULT_REGIONAL_PRICES,
  PLAN_FEATURE_CATALOG,
  REGIONAL_MARKETS,
  describePlanLimits,
} from '@yq/shared';

describe('what the plans promise', () => {
  it('lists no feature that was never built', () => {
    const text = JSON.stringify([PLAN_FEATURE_CATALOG, DEFAULT_PLAN_CATALOG]);
    expect(text).not.toMatch(/multiZoneVoice|prioritySla|Priority SLA/);
  });

  it('only switches on features that are in the catalog', () => {
    const known = new Set<string>(PLAN_FEATURE_CATALOG.map((f) => f.id));
    for (const plan of DEFAULT_PLAN_CATALOG) {
      expect(Object.keys(plan.features).filter((k) => !known.has(k))).toEqual(
        [],
      );
    }
  });

  it('says what an API key can do', () => {
    const api = PLAN_FEATURE_CATALOG.find((f) => f.id === 'apiAccess');
    expect(api?.description).toBe(
      'API keys to read, add and cancel visits from your own software.',
    );
  });

  it("puts Basic's real limits in plain words", () => {
    const basic = DEFAULT_PLAN_CATALOG.find((p) => p.type === 'BASIC');
    expect(describePlanLimits(basic?.limits)).toEqual([
      '1 location',
      '3 services',
      '3 queues',
      '3 staff members',
      '1,000 tickets a day',
      '3 journey stages',
    ]);
  });

  it('claims no tax that checkout does not add', () => {
    for (const m of REGIONAL_MARKETS) {
      expect(m.taxLabel).not.toMatch(/exclu|excl\.|GST|VAT|reverse/i);
    }
  });

  it('keeps the prices as they were', () => {
    expect(DEFAULT_PLAN_CATALOG.map((p) => [p.price, p.annualPrice])).toEqual([
      [0, 0],
      [69900, 699000],
      [139900, 1399000],
      [249900, 2499000],
      [499900, 4999000],
    ]);
    expect(DEFAULT_REGIONAL_PRICES.basic[1]).toMatchObject({
      monthlyPrice: 4900,
    });
  });
});
