import { asksForRatings, planLook, showsPoweredBy } from '@yq/shared';
import { codeMessage } from '../../visit/code-message';
import { tenantLook } from '../tenant-look';

const on = (features: object, more: object = {}) => ({
  name: 'Studio Zanele',
  subscriptions: { status: 'ACTIVE', plan: { features } },
  ...more,
});
const BASIC = on({ customBranding: false, whiteLabeling: false });
const GROWTH = on({ customBranding: true, whiteLabeling: false });
const PLUS = on({ customBranding: true, whiteLabeling: true });
const shown = (tenant: ReturnType<typeof on>, portal: object = {}) =>
  showsPoweredBy(planLook(tenant), { portal });

describe('asking for ratings and Google reviews', () => {
  const asks = (reviewAuditing: boolean | undefined, more: object = {}) =>
    asksForRatings({
      ...on({ reviewAuditing }),
      enableSmartReviews: true,
      ...more,
    });

  it('needs the plan and the switch', () => {
    expect(asks(true)).toBe(true);
    expect(asks(false)).toBe(false);
    expect(asks(undefined)).toBe(false);
    expect(asks(true, { enableSmartReviews: false })).toBe(false);
  });

  it('is on in a trial, and when one business got it as an extra', () => {
    const plan = { features: { reviewAuditing: false } };
    const metadata = { customFeatures: { reviewAuditing: true } };
    expect(
      asks(false, { subscriptions: { status: 'ACTIVE', plan, metadata } }),
    ).toBe(true);
    expect(
      asks(false, { subscriptions: { status: 'TRIAL', plan: null } }),
    ).toBe(true);
  });
});

describe('"Powered by Qmova"', () => {
  it('stays on the plan that includes it, whatever the switch says', () => {
    expect(shown(BASIC)).toBe(true);
    expect(shown(BASIC, { whiteLabelEnabled: true })).toBe(true);
  });

  it('goes with plans that may hide it, until the business shows it again', () => {
    expect(shown(GROWTH)).toBe(false);
    expect(shown(PLUS)).toBe(false);
    expect(shown(GROWTH, { whiteLabelEnabled: false })).toBe(true);
  });

  it('is hidden in a trial, and with an own web address', () => {
    const trial = { subscriptions: { status: 'TRIAL', plan: null } };
    expect(planLook(trial)).toEqual({
      customBranding: true,
      whiteLabeling: true,
    });
    expect(shown(on({}, { customPortalDomainStatus: 'VERIFIED' }))).toBe(false);
  });

  it('reads plan features saved as text, and extras for one business', () => {
    const plan = { features: '{"customBranding":false}' };
    expect(planLook({ subscriptions: { plan } }).customBranding).toBe(false);
    const metadata = { customFeatures: { customBranding: true } };
    expect(planLook({ subscriptions: { plan, metadata } }).customBranding).toBe(
      true,
    );
  });

  it('follows the switch in emails and in the WhatsApp code too', () => {
    const back = {
      customerExperience: { portal: { whiteLabelEnabled: false } },
    };
    expect(tenantLook(null, PLUS).whiteLabel).toBe(true);
    expect(tenantLook(null, { ...PLUS, ...back }).whiteLabel).toBe(false);
    expect(codeMessage(PLUS, '123456')).toBe(
      '*123456* is your code for Studio Zanele. It works for 5 minutes. Please do not share it.',
    );
    expect(codeMessage({ ...PLUS, ...back }, '123456')).toMatch(
      /Powered by Qmova$/,
    );
  });
});
