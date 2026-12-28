import { DEFAULT_PRIMARY } from '@yq/shared';

/** on: working. off: not set up yet. locked: not in the plan. */
export type SetupState = 'on' | 'off' | 'locked';

export interface SetupFacts {
  tenant: {
    branding?: unknown;
    customerExperience?: unknown;
    staffViewLayout?: unknown;
    selfServeModeEnabled?: boolean;
    enableSmartReviews?: boolean;
    chatbotEnabled?: boolean;
    whatsappConnected?: boolean;
    customPortalDomainStatus?: string;
    paymentAccount?: {
      accountStatus: string;
      paystackSubaccountCode?: string | null;
      chargesEnabled?: boolean;
    } | null;
    emailSettings?: {
      isEmailPaused?: boolean;
      replyToEmail?: string | null;
      googleReviewUrl?: string | null;
    } | null;
  };
  features: Record<string, unknown>;
  locations: {
    businessHours: unknown;
    googlePlaceId?: string | null;
    googleCalendarId?: string | null;
  }[];
  services: { allowAppointments: boolean; formConfig: unknown }[];
  counts: Partial<
    Record<
      | 'users'
      | 'invitations'
      | 'visits'
      | 'portalOpens'
      | 'stages'
      | 'rooms'
      | 'waitAlerts'
      | 'feePolicies'
      | 'cappedLines'
      | 'waitlist'
      | 'apiKeys'
      | 'webhooks'
      | 'sso',
      number
    >
  >;
}

const asObject = (v: unknown): Record<string, unknown> =>
  v && typeof v === 'object' && !Array.isArray(v)
    ? (v as Record<string, unknown>)
    : {};
const hasItems = (v: unknown): boolean =>
  Array.isArray(v)
    ? v.length > 0
    : Object.values(asObject(v)).some((x) => Array.isArray(x) && x.length > 0);

/**
 * What a business has working, from its own data and never from a box somebody
 * ticked. The keys are the ids of the help guides in the frontend; a guide
 * without a key here has nothing that can be measured.
 */
export function setupStatus(f: SetupFacts) {
  const { tenant: t, counts: c } = f;
  const some = (n?: number): SetupState => ((n ?? 0) > 0 ? 'on' : 'off');
  const yes = (v: unknown): SetupState => (v ? 'on' : 'off');
  const within = (feature: string, state: SetupState): SetupState =>
    state === 'on' || f.features[feature] === true ? state : 'locked';

  const experience = asObject(t.customerExperience);
  const brand = asObject(t.branding);
  const account = t.paymentAccount;

  return {
    hours: yes(
      f.locations.length > 0 && f.locations.every((l) => l.businessHours),
    ),
    services: yes(f.services.length),
    team: yes((c.users ?? 0) + (c.invitations ?? 0) > 1),
    'first-visit': some(c.visits),
    'qr-poster': some(c.portalOpens),
    'booking-page': yes(f.services.some((s) => s.allowAppointments)),
    'visit-stages': some(c.stages),
    'door-tablet': yes(t.selfServeModeEnabled),
    whatsapp: within('whatsappChat', yes(t.whatsappConnected)),
    'whatsapp-assistant': within(
      'whatsappChatbot',
      yes(t.chatbotEnabled && t.whatsappConnected),
    ),
    messages: yes(
      t.emailSettings?.replyToEmail && !t.emailSettings.isEmailPaused,
    ),
    'online-payments': yes(
      account &&
        !['DISABLED', 'NOT_CONNECTED'].includes(account.accountStatus) &&
        (account.paystackSubaccountCode || account.chargesEnabled),
    ),
    'deposits-and-fees': some(c.feePolicies),
    questions: yes(
      hasItems(experience.globalIntakeForm) ||
        f.services.some((s) => hasItems(s.formConfig)),
    ),
    // A link saved on a smaller plan reaches nobody, so it does not count as on.
    ratings:
      f.features.reviewAuditing === true
        ? yes(
            t.enableSmartReviews !== false &&
              (t.emailSettings?.googleReviewUrl ||
                f.locations.some((l) => l.googlePlaceId)),
          )
        : 'locked',
    branding: within(
      'customBranding',
      yes(
        brand.enabled &&
          (brand.logoUrl ||
            (brand.primaryColor && brand.primaryColor !== DEFAULT_PRIMARY)),
      ),
    ),
    'own-address': within(
      'customDomain',
      yes(t.customPortalDomainStatus === 'VERIFIED'),
    ),
    'google-calendar': yes(f.locations.some((l) => l.googleCalendarId)),
    'my-desk': yes(hasItems(asObject(t.staffViewLayout).templates)),
    'waitlist-and-limits': yes(c.waitlist || c.cappedLines),
    rooms: some(c.rooms),
    'wait-alerts': some(c.waitAlerts),
    branches: yes(f.locations.length > 1),
    'single-sign-on': some(c.sso),
    api: within('apiAccess', some(c.apiKeys)),
    webhooks: within('crmWebhooks', some(c.webhooks)),
  } satisfies Record<string, SetupState>;
}
