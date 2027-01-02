import type { PipeTransform, Type } from '@nestjs/common';
import { ROUTE_ARGS_METADATA } from '@nestjs/common/constants';
import { AuditController } from '../../audit/audit.controller';
import { BlogsController } from '../../blogs/blogs.controller';
import { CommunicationController } from '../../communication/communication.controller';
import { CopilotController } from '../../copilot/copilot.controller';
import { GoogleController } from '../../integrations/google/google.controller';
import { MessagesController } from '../../messages/messages.controller';
import { NotificationsController } from '../../notifications/notifications.controller';
import { PaymentsController } from '../../payments/payments.controller';
import { PoliciesController } from '../../policies/policies.controller';
import { ServiceCatalogController } from '../../service-catalog/service-catalog.controller';
import { ServiceFlowController } from '../../service-flow/service-flow.controller';
import { SsoAuthController } from '../../sso/sso-auth.controller';
import { TenantController } from '../../tenant/tenant.controller';
import { SuperAdminController } from '../super-admin.controller';

// Jest cannot load this package, and no body needs it.
jest.mock('jose', () => ({}));

/** Runs a body through the check that stands in front of the real route. */
async function check(controller: Type, route: string, sent: object) {
  const args = Reflect.getMetadata(
    ROUTE_ARGS_METADATA,
    controller,
    route,
  ) as Record<string, { pipes: PipeTransform[] }>;
  const pipe = Object.values(args).flatMap((arg) => arg.pipes)[0];
  return (await pipe.transform(JSON.parse(JSON.stringify(sent)), {
    type: 'custom',
  })) as unknown;
}

const layout = {
  version: 2,
  templates: [
    {
      id: 'tpl-1',
      name: 'Front desk',
      description: '',
      color: '#0284C7',
      mode: 'split',
      layout: [{ id: 'w1', widget: 'CustomFormWidget', x: 0, settings: null }],
    },
  ],
  assignments: { 'staff-1': 'tpl-1' },
};
const catalogRow = {
  name: 'Cola',
  category: 'Drinks',
  unitPrice: 2500,
  currency: 'ZAR',
  description: 'Cold',
  imageUrl: 'https://x.test/c.png',
  maxQty: 10,
  isAvailable: true,
};
const blog = {
  title: 'Queues',
  slug: 'queues',
  excerpt: '',
  content: '# Hi',
  coverImage: '',
  authorName: '',
  seoTitle: '',
  seoDescription: '',
  published: false,
};
const limits = {
  maxLocations: null,
  maxServices: 5,
  maxQueues: 5,
  maxStaff: null,
  maxVisits: 1000,
  customFeatures: { sso: true, api: null },
  note: 'Deal',
};
const step = {
  stepOrder: 1,
  name: 'Consult',
  type: 'SERVICE',
  trigger: 'MANUAL_STAFF',
  customerView: { title: 'Now', showEta: true },
  orderItems: [{ id: 'a', price: 12000, options: [{ name: 'Large' }] }],
  outcomeOptions: ['Done'],
  expectedDuration: null,
};

// Copied from the pages that send them (and the shapes the services read).
const payloads: [Type, string, object][] = [
  [SuperAdminController, 'setCustomLimits', limits],
  [
    SuperAdminController,
    'createUser',
    {
      tenantId: 't1',
      name: '',
      email: 'a@b.co',
      password: '',
      role: 'OWNER',
      isDemo: true,
      demoDays: 30,
    },
  ],
  [SuperAdminController, 'toggleDemo', { isDemo: false, demoDays: 0 }],
  [
    SuperAdminController,
    'updateUser',
    { name: null, demoDays: '7', isDemo: true, skills: ['a'] },
  ],
  [
    SuperAdminController,
    'assignPlan',
    {
      planId: 'p1',
      durationMonths: 3,
      isComplimentary: true,
      isFree: true,
      reason: 'Pilot',
    },
  ],
  [SuperAdminController, 'extendSubscription', { months: 1 }],
  [SuperAdminController, 'extendSubscription', { days: '14' }],
  [
    SuperAdminController,
    'setPlanPrices',
    { prices: [{ currency: 'INR', monthlyPrice: 99900, annualPrice: 0 }] },
  ],
  [
    SuperAdminController,
    'createPlan',
    {
      name: 'Basic',
      description: null,
      price: 100,
      currency: 'ZAR',
      features: { sso: false },
      limits: { maxQueues: '5', dailyTicketCap: 100 },
      status: 'ACTIVE',
      type: 'BASIC',
    },
  ],
  [SuperAdminController, 'updatePlan', { features: ['sso'], sortOrder: 2 }],
  [
    SuperAdminController,
    'updateTenant',
    {
      name: 'Acme',
      operatingMode: 'QUEUE_ONLY',
      branding: { color: '#fff', nested: { logo: null } },
      staffViewLayout: [{ id: 'w1' }],
      supportEmail: null,
      operatingCountries: ['ZA'],
    },
  ],
  [
    SuperAdminController,
    'createBlueprint',
    { key: 'k', name: 'K', tenantId: null, steps: [step] },
  ],
  [SuperAdminController, 'addBlueprintStep', step],
  [SuperAdminController, 'updateBlueprintStep', { name: 'Only this' }],
  [
    SuperAdminController,
    'testPaymentRedirect',
    { amount: 10, isTestMode: true },
  ],
  [TenantController, 'updateMyStaffView', { staffViewLayout: layout }],
  [TenantController, 'updateMyStaffView', layout],
  [
    TenantController,
    'assignMyStaffViewTemplate',
    { staffId: 's1', userId: 'u1', templateId: null },
  ],
  [
    NotificationsController,
    'subscribe',
    {
      accessToken: 'tok',
      subscription: {
        endpoint: 'https://fcm.googleapis.com/fcm/send/1',
        expirationTime: null,
        keys: { p256dh: 'a', auth: 'b' },
      },
    },
  ],
  [
    CommunicationController,
    'saveCommunicationMatrix',
    {
      waterfallRules: { skipWhatsAppIfTabActive: true, maxWhatsAppPerVisit: 3 },
      eventOverrides: { TURN_NOW: { channels: { whatsapp: false } } },
    },
  ],
  [
    CommunicationController,
    'saveCommunicationMatrix',
    { autoSendInvoice: false },
  ],
  [PaymentsController, 'cancelPayment', { transactionRef: 'R1' }],
  [PaymentsController, 'cancelPayment', { transactionId: 'T1' }],
  [MessagesController, 'toggleBotAlias', { paused: false }],
  [
    MessagesController,
    'toggleBotAlias',
    { agentInfo: { agentName: 'Nia', agentId: 'u1', agentRole: 'STAFF' } },
  ],
  [
    MessagesController,
    'updateInboxCustomer',
    { name: 'Nia', email: '', notes: '', isVip: true, isBlocked: false },
  ],
  [BlogsController, 'createBlog', blog],
  [BlogsController, 'updateBlog', blog],
  [BlogsController, 'updateBlog', { published: true }],
  [
    PoliciesController,
    'acceptPolicy',
    { type: 'TERMS_OF_SERVICE', version: '1.0' },
  ],
  [
    PoliciesController,
    'saveCookiePreferences',
    {
      anonymousId: 'x',
      preferences: {
        necessary: true,
        analytics: false,
        functional: true,
        marketing: false,
      },
    },
  ],
  [
    AuditController,
    'logFrontendEvent',
    {
      action: 'Page View',
      resource: '/dashboard',
      details: { url: 'https://x.test/a', more: { deep: [1, null] } },
    },
  ],
  [
    CopilotController,
    'updateTenantQuota',
    { monthlyTokenQuota: 750000, monthlyRequestQuota: 1500 },
  ],
  [ServiceFlowController, 'applyTemplate', { includedStepNames: ['A'] }],
  [ServiceFlowController, 'applyTemplate', {}],
  [
    ServiceFlowController,
    'simulateFlow',
    {
      outcome: 'PASS',
      outcomesByStep: { s1: 'FAIL' },
      formData: { age: 4 },
      tags: ['vip'],
      accompanyingGuests: 2,
      maxSteps: 10,
    },
  ],
  [ServiceCatalogController, 'importItems', { items: [catalogRow] }],
  [
    ServiceCatalogController,
    'importItems',
    { items: [{ name: 'Tea', price: '12', maxQty: '3', taxRate: '15' }] },
  ],
  [SsoAuthController, 'samlAcs', { SAMLResponse: 'PHNhbWw+', RelayState: 'r' }],
  [
    GoogleController,
    'updateBusinessProfileSettings',
    {
      locations: [
        {
          id: 'l1',
          googleIntegrationId: null,
          googlePlaceId: 'ChIJ',
          googleCalendarId: null,
        },
      ],
    },
  ],
];

describe('what the pages send reaches the service whole', () => {
  it.each(payloads)('%p %s', async (controller, route, sent) => {
    expect(await check(controller, route, sent)).toEqual(sent);
  });

  it.each<[Type, string]>([
    [SuperAdminController, 'setPlanPrices'],
    [TenantController, 'connectCustomDomain'],
    [NotificationsController, 'subscribe'],
    [CommunicationController, 'verifyCustomDomain'],
    [CommunicationController, 'verifyCustomEmail'],
    [MessagesController, 'sendPaymentLink'],
    [ServiceCatalogController, 'importItems'],
    [GoogleController, 'setBookingButton'],
  ])('%p %s keeps its own words for a missing field', async (c, route) => {
    expect(await check(c, route, {})).toEqual({});
  });
});

describe('what no page sends', () => {
  it('never lets a visitor write other columns with the cookie choices', async () => {
    expect(
      await check(PoliciesController, 'saveCookiePreferences', {
        anonymousId: 'x',
        preferences: { analytics: true, userId: 'someone-else' },
      }),
    ).toEqual({ anonymousId: 'x', preferences: { analytics: true } });
  });

  it.each<[Type, string, object]>([
    [SuperAdminController, 'resetPassword', { password: { a: 1 } }],
    [SuperAdminController, 'createPlan', { price: 1 }],
    [SuperAdminController, 'addBlueprintStep', { name: 'No order' }],
    [SuperAdminController, 'updatePlan', { features: 'all' }],
    [SuperAdminController, 'extendSubscription', { days: 'soon' }],
    [TenantController, 'updateMyStaffView', { staffViewLayout: [] }],
    [CommunicationController, 'saveCommunicationMatrix', { quietHours: 1 }],
    [ServiceCatalogController, 'importItems', { items: 'a,b' }],
    [NotificationsController, 'updatePresence', { accessToken: {} }],
  ])('%p %s answers 400 to %j', async (controller, route, sent) => {
    await expect(check(controller, route, sent)).rejects.toMatchObject({
      status: 400,
    });
  });
});
