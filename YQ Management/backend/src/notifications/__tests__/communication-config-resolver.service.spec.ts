import { CommunicationConfigResolverService } from '../communication-config-resolver.service';

describe('CommunicationConfigResolverService', () => {
  const createService = (overrides?: {
    tenant?: any;
    location?: any;
    service?: any;
    step?: any;
  }) => {
    const prisma = {
      tenant: {
        findUnique: jest.fn().mockResolvedValue(overrides?.tenant ?? null),
      },
      location: {
        findUnique: jest.fn().mockResolvedValue(overrides?.location ?? null),
      },
      service: {
        findUnique: jest.fn().mockResolvedValue(overrides?.service ?? null),
      },
      flowStepTemplate: {
        findUnique: jest.fn().mockResolvedValue(overrides?.step ?? null),
      },
    } as any;

    return new CommunicationConfigResolverService(prisma);
  };

  it('applies per-event Matrix eventOverrides mapped via EVENT_TO_MATRIX_ID', async () => {
    const svc = createService({
      tenant: {
        communicationConfig: {
          eventOverrides: {
            OP_01: {
              channels: {
                socket: false,
                webPush: false,
                email: true,
                whatsapp: false,
                sms: false,
              },
            },
            OP_11: {
              channels: {
                socket: true,
                webPush: true,
                email: false,
                whatsapp: true,
                sms: true,
              },
            },
          },
        },
      },
    });

    const bookingPolicy = await svc.resolvePolicy({
      tenantId: 't1',
      eventType: 'APPOINTMENT_BOOKED',
    });
    expect(bookingPolicy.channelsEnabled).toEqual({
      liveSocket: false,
      webPush: false,
      email: true,
      whatsapp: false,
      sms: false,
    });

    const callPolicy = await svc.resolvePolicy({
      tenantId: 't1',
      eventType: 'TICKET_CALLED',
    });
    expect(callPolicy.channelsEnabled).toEqual({
      liveSocket: true,
      webPush: true,
      email: false,
      whatsapp: true,
      sms: true,
    });
  });

  it('lower layers cascade after Matrix eventOverrides but cannot re-enable a channel', async () => {
    const svc = createService({
      tenant: {
        communicationConfig: {
          eventOverrides: {
            OP_08: {
              channels: {
                socket: true,
                webPush: true,
                email: false,
                whatsapp: false,
                sms: false,
              },
            },
          },
        },
      },
      location: {
        communicationConfig: {
          inheritFromParent: true,
          channelsEnabled: { email: true },
        },
      },
      service: {
        communicationConfig: {
          inheritFromParent: true,
          channelsEnabled: { whatsapp: true },
        },
      },
      step: {
        notifyCustomerOnActivation: true,
        notificationRules: {
          channelsEnabled: { whatsapp: false, email: true },
        },
      },
    });

    const policy = await svc.resolvePolicy({
      tenantId: 't1',
      locationId: 'l1',
      serviceId: 's1',
      stageTemplateId: 'st1',
      eventType: 'STAGE_TRANSITION',
    });

    // email: event switched it off, so the branch/stage "true" is ignored
    expect(policy.channelsEnabled).toEqual({
      liveSocket: true,
      webPush: true,
      email: false,
      whatsapp: false,
      sms: false,
    });
  });
});
