import { setupStatus, type SetupFacts } from '../setup-status';

const fresh: SetupFacts = {
  tenant: {},
  features: { customBranding: true, whatsappChat: true, whatsappChatbot: true },
  locations: [{ businessHours: null }],
  services: [{ allowAppointments: true, formConfig: null }],
  counts: {},
};
const business = (over: Partial<SetupFacts>): SetupFacts => ({
  ...fresh,
  ...over,
});

describe('what a business has switched on', () => {
  it('finds almost nothing on the first day', () => {
    const s = setupStatus(fresh);
    expect(s).toMatchObject({
      hours: 'off',
      services: 'on',
      team: 'off',
      'first-visit': 'off',
      'booking-page': 'on',
      whatsapp: 'off',
      'online-payments': 'off',
    });
  });

  it('needs hours at every branch', () => {
    const open = { monday: { isOpen: true } };
    const hours = (...all: unknown[]) =>
      setupStatus(
        business({
          locations: all.map((businessHours) => ({ businessHours })),
        }),
      ).hours;
    expect(hours(open)).toBe('on');
    expect(hours(open, null)).toBe('off');
    expect(hours()).toBe('off');
  });

  it('counts an open invitation as a team', () => {
    expect(setupStatus(business({ counts: { users: 2 } })).team).toBe('on');
    expect(setupStatus(business({ counts: { users: 1 } })).team).toBe('off');
    expect(
      setupStatus(business({ counts: { users: 1, invitations: 1 } })).team,
    ).toBe('on');
  });

  it('says ratings are not in the plan, even with a review link saved', () => {
    const tenant = {
      enableSmartReviews: true,
      emailSettings: { googleReviewUrl: 'https://g.page/r/x' },
    };
    const ratings = (reviewAuditing: boolean) =>
      setupStatus(business({ tenant, features: { reviewAuditing } })).ratings;
    expect(ratings(true)).toBe('on');
    expect(ratings(false)).toBe('locked');
  });

  it('says what the plan does not include, unless it is still working', () => {
    const basic = business({ features: {} });
    expect(setupStatus(basic)).toMatchObject({
      whatsapp: 'locked',
      'whatsapp-assistant': 'locked',
      branding: 'locked',
      'own-address': 'locked',
      api: 'locked',
    });
    expect(
      setupStatus({
        ...basic,
        tenant: { customPortalDomainStatus: 'VERIFIED' },
      })['own-address'],
    ).toBe('on');
  });

  it('needs an account and the switch before customers can pay online', () => {
    const pay = (paymentAccount: SetupFacts['tenant']['paymentAccount']) =>
      setupStatus(business({ tenant: { paymentAccount } }))['online-payments'];
    expect(pay({ accountStatus: 'ENABLED' })).toBe('off');
    expect(
      pay({ accountStatus: 'DISABLED', paystackSubaccountCode: 'x' }),
    ).toBe('off');
    expect(pay({ accountStatus: 'ENABLED', paystackSubaccountCode: 'x' })).toBe(
      'on',
    );
    expect(pay({ accountStatus: 'ENABLED', chargesEnabled: true })).toBe('on');
  });

  it('only calls the assistant on when WhatsApp is connected too', () => {
    const assistant = (tenant: SetupFacts['tenant']) =>
      setupStatus(business({ tenant }))['whatsapp-assistant'];
    expect(assistant({ chatbotEnabled: true })).toBe('off');
    expect(assistant({ chatbotEnabled: true, whatsappConnected: true })).toBe(
      'on',
    );
  });

  it('counts an own logo or an own colour as an own look, once it is switched on', () => {
    const look = (branding: object) =>
      setupStatus(
        business({ tenant: { branding }, features: { customBranding: true } }),
      ).branding;
    expect(look({ enabled: true, primaryColor: '#14245C', logoUrl: '' })).toBe(
      'off',
    );
    expect(look({ enabled: true, primaryColor: '#0f766e' })).toBe('on');
    expect(look({ enabled: true, logoUrl: '/logo.png' })).toBe('on');
    expect(look({ enabled: false, logoUrl: '/logo.png' })).toBe('off');
  });

  it('reads questions from the business and from a service', () => {
    const questions = (over: Partial<SetupFacts>) =>
      setupStatus(business(over)).questions;
    expect(questions({})).toBe('off');
    expect(
      questions({
        tenant: { customerExperience: { globalIntakeForm: [{ id: 'q' }] } },
      }),
    ).toBe('on');
    expect(
      questions({
        services: [{ allowAppointments: false, formConfig: [{ id: 'q' }] }],
      }),
    ).toBe('on');
  });
});
