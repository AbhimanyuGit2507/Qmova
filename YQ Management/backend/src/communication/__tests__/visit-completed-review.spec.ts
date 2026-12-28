import { VisitNotificationService } from '../visit-notification.service';

/**
 * Post-Visit CSAT & Recovery: every completed visit gets the same review ask,
 * and a long wait alerts the manager privately instead of hiding the ask.
 */
function completedVisit(overrides: Record<string, unknown> = {}) {
  return {
    id: 'visit-1',
    tenantId: 'ten-1',
    locationId: 'loc-1',
    displayId: 'A-012',
    accessToken: 'tok-1',
    scheduledTime: null,
    waitingStart: new Date('2026-12-20T10:00:00.000Z'),
    serviceStart: new Date('2026-12-20T10:32:00.000Z'), // 32 min wait
    completedAt: new Date('2026-12-20T11:00:00.000Z'),
    queueId: 'q-1',
    serviceId: 'svc-1',
    customerId: 'cust-1',
    createdAt: new Date('2026-12-20T09:59:00.000Z'),
    currentState: 'COMPLETED',
    cancelledBy: null,
    cancelReason: null,
    metadata: {},
    surveySent: false,
    rating: null,
    customer: { name: 'Thabo', phone: '0821234567', email: null },
    service: { name: 'Consultation', expectedDuration: 15 },
    queue: { name: 'Main' },
    location: {
      name: 'Main Branch',
      googlePlaceId: 'ChIJ123',
      timezone: 'UTC',
    },
    tenant: {
      name: 'Acme Clinic',
      subdomain: 'acme',
      customPortalDomain: null,
      customPortalDomainStatus: null,
      whatsappConnected: true,
      whatsappInstanceId: 'inst-1',
      smsConnected: false,
      smsProvider: null,
      enableSmartReviews: true,
      reviewWaitThresholdMins: 15,
      subscriptions: { plan: { features: { reviewAuditing: true } } },
    },
    ...overrides,
  };
}

function build(visit: ReturnType<typeof completedVisit>) {
  const prisma: any = {
    visit: {
      findUnique: jest.fn().mockResolvedValue(visit),
      update: jest.fn(),
    },
    chatSession: {
      findUnique: jest.fn().mockResolvedValue(null),
      upsert: jest.fn().mockResolvedValue({}),
    },
    customerConversation: {
      upsert: jest.fn().mockResolvedValue({ id: 'conv-1' }),
    },
    message: {
      findFirst: jest.fn().mockResolvedValue(null),
      create: jest.fn().mockResolvedValue({ id: 'msg-1' }),
    },
  };
  const orchestrator: any = {
    dispatch: jest.fn().mockResolvedValue({ success: true }),
  };
  const realtime: any = { broadcastTenantUpdate: jest.fn() };
  const service = new VisitNotificationService(prisma, orchestrator, realtime);
  const sent = () => {
    const [, event, facts, words] = orchestrator.dispatch.mock.calls[0];
    return { event, asks: facts.askForRating, ...words };
  };
  return { service, prisma, orchestrator, realtime, sent };
}

const payload = { visitId: 'visit-1', tenantId: 'ten-1' } as any;

describe('VISIT_COMPLETED review ask', () => {
  it('sends the rating ask and Google link even when the wait was over the threshold', async () => {
    const t = build(completedVisit());

    await t.service.notify('VISIT_COMPLETED', payload);

    expect(t.sent()).toMatchObject({
      event: 'VISIT_COMPLETED_REVIEW',
      asks: true,
      note: expect.stringContaining(
        'https://search.google.com/local/writereview?placeid=ChIJ123',
      ),
    });
  });

  it('sends the identical ask to a short-wait and a long-wait customer', async () => {
    const long = build(completedVisit());
    const short = build(
      completedVisit({ serviceStart: new Date('2026-12-20T10:05:00.000Z') }),
    );

    await long.service.notify('VISIT_COMPLETED', payload);
    await short.service.notify('VISIT_COMPLETED', payload);

    expect(long.sent()).toEqual(short.sent());
  });

  it('still asks when wait timestamps are missing', async () => {
    const t = build(completedVisit({ waitingStart: null }));

    await t.service.notify('VISIT_COMPLETED', payload);

    expect(t.sent().asks).toBe(true);
    expect(t.prisma.message.create).not.toHaveBeenCalled();
  });

  it('sends no ask when the workspace has the feature switched off', async () => {
    const visit = completedVisit();
    (visit.tenant as any).enableSmartReviews = false;
    const t = build(visit);

    await t.service.notify('VISIT_COMPLETED', payload);

    expect(t.sent()).toMatchObject({
      asks: false,
      note: undefined,
      message: expect.stringContaining('thank you for visiting'),
    });
    expect(t.prisma.message.create).not.toHaveBeenCalled();
  });
});

describe('a plan without review requests', () => {
  it('thanks the customer, and neither asks, links to Google nor alerts', async () => {
    const visit = completedVisit();
    visit.tenant.subscriptions.plan.features.reviewAuditing = false;
    const t = build(visit);

    await t.service.notify('VISIT_COMPLETED', payload);

    expect(t.sent()).toMatchObject({
      asks: false,
      note: undefined,
      message: expect.stringContaining('thank you for visiting'),
    });
    expect(t.prisma.chatSession.upsert).not.toHaveBeenCalled();
    expect(t.prisma.message.create).not.toHaveBeenCalled();
  });
});

describe('VISIT_COMPLETED long-wait recovery alert', () => {
  it('files a private manager alert when the wait was over the threshold', async () => {
    const t = build(completedVisit());

    await t.service.notify('VISIT_COMPLETED', payload);

    expect(t.prisma.message.create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        tenantId: 'ten-1',
        visitId: 'visit-1',
        sender: 'SYSTEM',
        isRead: false,
        body: expect.stringContaining('Long wait'),
      }),
    });
    expect(t.realtime.broadcastTenantUpdate).toHaveBeenCalledWith(
      'ten-1',
      'NEW_INBOX_MESSAGE',
      expect.anything(),
    );
  });

  it('files no alert when the wait was within the threshold', async () => {
    const t = build(
      completedVisit({ serviceStart: new Date('2026-12-20T10:15:00.000Z') }),
    );

    await t.service.notify('VISIT_COMPLETED', payload);

    expect(t.prisma.message.create).not.toHaveBeenCalled();
  });
});

describe('the message when a visit starts', () => {
  const started = async (stage: object | null) => {
    const { service, prisma, orchestrator } = build(completedVisit());
    prisma.visitStep = { findFirst: jest.fn().mockResolvedValue(stage) };
    await service.notify('VISIT_STARTED', payload);
    return orchestrator.dispatch.mock.calls;
  };

  it('stays away when there is nothing for the customer to do', async () => {
    expect(await started(null)).toHaveLength(0);
    expect(
      await started({
        name: 'Wash',
        templateStep: { customerInstruction: '' },
      }),
    ).toHaveLength(0);
  });

  it('passes on what the first stage asks, once', async () => {
    const templateStep = { customerInstruction: 'Please go to room 2.' };
    const [call] = await started({ name: 'Vitals', templateStep });
    expect(call[3].message).toContain('Please go to room 2.');
    expect(
      await started({
        name: 'Vitals',
        templateStep: { ...templateStep, notifyCustomerOnActivation: true },
      }),
    ).toHaveLength(0);
  });
});
