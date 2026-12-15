import { Test, TestingModule } from '@nestjs/testing';
import {
  CommunicationConfigResolverService,
  DEFAULT_COMMUNICATION_POLICY,
  matrixAllowsWhatsApp,
} from './communication-config-resolver.service';
import { PrismaService } from '../prisma/prisma.service';

describe('CommunicationConfigResolverService', () => {
  let resolver: CommunicationConfigResolverService;
  let prismaMock: any;

  beforeEach(async () => {
    prismaMock = {
      tenant: {
        findUnique: jest.fn(),
      },
      location: {
        findUnique: jest.fn(),
      },
      service: {
        findUnique: jest.fn(),
      },
      flowStepTemplate: {
        findUnique: jest.fn(),
      },
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        CommunicationConfigResolverService,
        { provide: PrismaService, useValue: prismaMock },
      ],
    }).compile();

    resolver = module.get<CommunicationConfigResolverService>(
      CommunicationConfigResolverService,
    );
  });

  it('1. should resolve default policy when all configs are empty', async () => {
    prismaMock.tenant.findUnique.mockResolvedValue({ communicationConfig: {} });

    const policy = await resolver.resolvePolicy({
      tenantId: 'tenant-1',
    });

    expect(policy.channelsEnabled).toEqual(
      DEFAULT_COMMUNICATION_POLICY.channelsEnabled,
    );
    expect(policy.waterfallRules.skipWhatsAppIfTabActive).toBe(true);
    expect(policy.waterfallRules.maxWhatsAppPerVisit).toBe(2);
  });

  it('2. should merge Tenant-level custom communication config', async () => {
    prismaMock.tenant.findUnique.mockResolvedValue({
      communicationConfig: {
        channelsEnabled: {
          sms: true,
          whatsapp: false,
        },
        waterfallRules: {
          maxWhatsAppPerVisit: 1,
        },
      },
    });

    const policy = await resolver.resolvePolicy({
      tenantId: 'tenant-1',
    });

    expect(policy.channelsEnabled.sms).toBe(true);
    expect(policy.channelsEnabled.whatsapp).toBe(false);
    expect(policy.channelsEnabled.email).toBe(true); // default preserved
    expect(policy.waterfallRules.maxWhatsAppPerVisit).toBe(1);
  });

  it('3. should cascade Location-level overrides over Tenant-level config', async () => {
    prismaMock.tenant.findUnique.mockResolvedValue({
      communicationConfig: {
        channelsEnabled: {
          whatsapp: true,
          webPush: true,
        },
      },
    });
    prismaMock.location.findUnique.mockResolvedValue({
      communicationConfig: {
        hasLobbyTv: true,
        channelsEnabled: {
          whatsapp: false, // Lobby TV suppresses WhatsApp
        },
      },
    });

    const policy = await resolver.resolvePolicy({
      tenantId: 'tenant-1',
      locationId: 'loc-1',
    });

    expect(policy.channelsEnabled.whatsapp).toBe(false);
    expect(policy.channelsEnabled.webPush).toBe(true); // inherited
  });

  it('4. should cascade Service-level overrides over Location and Tenant config', async () => {
    prismaMock.tenant.findUnique.mockResolvedValue({
      communicationConfig: {
        channelsEnabled: {
          whatsapp: true,
          email: true,
        },
      },
    });
    prismaMock.location.findUnique.mockResolvedValue({
      communicationConfig: {
        channelsEnabled: {
          whatsapp: true,
        },
      },
    });
    prismaMock.service.findUnique.mockResolvedValue({
      communicationConfig: {
        inheritFromParent: true,
        channelsEnabled: {
          whatsapp: false, // Service disables WhatsApp
        },
      },
    });

    const policy = await resolver.resolvePolicy({
      tenantId: 'tenant-1',
      locationId: 'loc-1',
      serviceId: 'svc-1',
    });

    expect(policy.channelsEnabled.whatsapp).toBe(false);
    expect(policy.channelsEnabled.email).toBe(true);
  });

  it('5. should cascade FlowStepTemplate (Journey Stage) rules and respect notifyCustomerOnActivation: false', async () => {
    prismaMock.tenant.findUnique.mockResolvedValue({ communicationConfig: {} });
    prismaMock.flowStepTemplate.findUnique.mockResolvedValue({
      notifyCustomerOnActivation: false,
      notificationRules: {},
    });

    const policy = await resolver.resolvePolicy({
      tenantId: 'tenant-1',
      stageTemplateId: 'stage-mute-1',
    });

    // Muted stage should disable all customer channels
    expect(policy.channelsEnabled.liveSocket).toBe(false);
    expect(policy.channelsEnabled.webPush).toBe(false);
    expect(policy.channelsEnabled.email).toBe(false);
    expect(policy.channelsEnabled.whatsapp).toBe(false);
  });

  it('6. should allow stageTemplate notificationRules to customize channels for specific intermediate stage', async () => {
    prismaMock.tenant.findUnique.mockResolvedValue({ communicationConfig: {} });
    prismaMock.flowStepTemplate.findUnique.mockResolvedValue({
      notifyCustomerOnActivation: true,
      notificationRules: {
        channelsEnabled: {
          whatsapp: false, // Don't burn WhatsApp for lab/vitals
          webPush: true,
          liveSocket: true,
        },
      },
    });

    const policy = await resolver.resolvePolicy({
      tenantId: 'tenant-1',
      stageTemplateId: 'stage-vitals-1',
    });

    expect(policy.channelsEnabled.whatsapp).toBe(false);
    expect(policy.channelsEnabled.webPush).toBe(true);
    expect(policy.channelsEnabled.liveSocket).toBe(true);
  });

  it('7. should map Journey Builder waterfallCondition onto waterfallRules', async () => {
    prismaMock.tenant.findUnique.mockResolvedValue({ communicationConfig: {} });
    prismaMock.flowStepTemplate.findUnique.mockResolvedValue({
      notifyCustomerOnActivation: true,
      notificationRules: { waterfallCondition: 'ALWAYS' },
    });

    const always = await resolver.resolvePolicy({
      tenantId: 'tenant-1',
      stageTemplateId: 'stage-always',
    });
    expect(always.waterfallRules.skipWhatsAppIfTabActive).toBe(false);

    prismaMock.flowStepTemplate.findUnique.mockResolvedValue({
      notifyCustomerOnActivation: true,
      notificationRules: {
        waterfallCondition: 'ALWAYS',
        waterfallRules: { skipWhatsAppIfTabActive: true },
      },
    });
    const explicit = await resolver.resolvePolicy({
      tenantId: 'tenant-1',
      stageTemplateId: 'stage-explicit',
    });
    expect(explicit.waterfallRules.skipWhatsAppIfTabActive).toBe(true);
  });

  it('8. a branch cannot re-enable a channel the workspace turned off for an event', async () => {
    prismaMock.tenant.findUnique.mockResolvedValue({
      communicationConfig: {
        eventOverrides: { OP_01: { channels: { whatsapp: false } } },
      },
    });
    // a saved branch always stores the full channel set
    prismaMock.location.findUnique.mockResolvedValue({
      communicationConfig: {
        channelsEnabled: {
          liveSocket: true,
          webPush: false,
          email: true,
          whatsapp: true,
          sms: false,
        },
      },
    });
    prismaMock.flowStepTemplate.findUnique.mockResolvedValue({
      notifyCustomerOnActivation: true,
      notificationRules: { channelsEnabled: { whatsapp: true } },
    });

    const booked = await resolver.resolvePolicy({
      tenantId: 'tenant-1',
      locationId: 'loc-1',
      stageTemplateId: 'stage-1',
      eventType: 'APPOINTMENT_BOOKED',
    });
    expect(booked.channelsEnabled.whatsapp).toBe(false);
    expect(booked.channelsEnabled.webPush).toBe(false); // branch switched it off
    expect(booked.channelsEnabled.email).toBe(true);

    const called = await resolver.resolvePolicy({
      tenantId: 'tenant-1',
      locationId: 'loc-1',
      eventType: 'TICKET_CALLED',
    });
    expect(called.channelsEnabled.whatsapp).toBe(true);
  });

  it('9. matrixAllowsWhatsApp honours workspace and per-event switches', () => {
    expect(matrixAllowsWhatsApp(null, 'OP_04')).toBe(true);
    expect(
      matrixAllowsWhatsApp(
        { eventOverrides: { OP_04: { channels: { whatsapp: false } } } },
        'OP_04',
      ),
    ).toBe(false);
    expect(
      matrixAllowsWhatsApp(
        { eventOverrides: { OP_04: { channels: { whatsapp: false } } } },
        'OP_03',
      ),
    ).toBe(true);
    expect(
      matrixAllowsWhatsApp({ channelsEnabled: { whatsapp: false } }, 'OP_15'),
    ).toBe(false);
  });
});
