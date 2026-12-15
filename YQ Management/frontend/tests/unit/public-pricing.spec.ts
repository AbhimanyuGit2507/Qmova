import { test, expect } from '@playwright/test';
import { DEFAULT_PLAN_CATALOG } from '@yq/shared';
import { FALLBACK_PLANS, PUBLIC_TIERS, planTier, publicTiers, type BackendPublicPlan } from '../../src/config/qmova-pricing';

test.describe('public pricing tiers', () => {
  test('fallback shows the backend catalog: four paid tiers, no trial card', () => {
    const tiers = publicTiers(FALLBACK_PLANS);
    expect(tiers.map(planTier)).toEqual([...PUBLIC_TIERS]);
    expect(tiers.map((p) => p.price)).toEqual(
      DEFAULT_PLAN_CATALOG.filter((p) => p.type !== 'TRIAL').map((p) => p.price),
    );
  });

  test('live plans are ordered by tier, one per tier, legacy names mapped', () => {
    const plan = (id: string, name: string, type: string, price: number): BackendPublicPlan => ({
      id,
      name,
      type,
      price,
      annualPrice: price * 10,
      currency: 'USD',
      description: '',
      features: {},
      limits: {},
      availableCurrencies: ['USD'],
    } as BackendPublicPlan);
    const tiers = publicTiers([
      plan('e', 'Enterprise', 'ENTERPRISE', 400),
      plan('t', 'Free Trial', 'TRIAL', 0),
      plan('p', 'Pro', 'PRO', 300),
      plan('g', 'Growth', 'GROWTH', 200),
      plan('g2', 'Growth Old', 'GROWTH', 250),
      plan('b', 'Basic', 'BASIC', 100),
    ]);
    expect(tiers.map((p) => p.id)).toEqual(['b', 'g', 'p', 'e']);
  });
});
