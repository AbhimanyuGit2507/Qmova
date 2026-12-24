import { test, expect } from '@playwright/test';
import { DEFAULT_PLAN_CATALOG, parseSignupPlan } from '@yq/shared';
import { planBullets } from '../../src/components/landing/PricingSection';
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

test.describe('plan card bullets', () => {
  const tiers = publicTiers(FALLBACK_PLANS);

  test('Basic says how many services and steps it allows', () => {
    const basic = planBullets(tiers[0]);
    expect(basic).toContain('Up to 3 services');
    expect(basic).toContain('Up to 3 steps in a visit');
  });

  test('no card promises voice zones or a support response time', () => {
    const all = tiers.flatMap((t, i) => planBullets(t, tiers[i - 1])).join('\n');
    expect(all).not.toMatch(/zone|priority|SLA/i);
  });
});

test.describe('?plan= from /pricing to sign-up', () => {
  test('accepts the four paid tiers in any case, rejects everything else', () => {
    expect(parseSignupPlan('growth')).toBe('growth');
    expect(parseSignupPlan(' Plus ')).toBe('plus');
    expect(parseSignupPlan('ENTERPRISE')).toBe('enterprise');
    for (const bad of ['trial', 'pro', '', 'growth;drop', undefined, ['basic'], 5]) {
      expect(parseSignupPlan(bad)).toBeNull();
    }
  });

  test('every tier the pricing cards link to is a valid sign-up plan', () => {
    for (const plan of publicTiers(FALLBACK_PLANS)) {
      expect(parseSignupPlan(planTier(plan))).toBe(planTier(plan));
    }
  });
});
