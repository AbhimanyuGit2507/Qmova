import { WHATSAPP_PER_VISIT, messageChannels } from '@yq/shared';
import { Injectable, Logger } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';

export interface ChannelPolicy {
  webPush: boolean;
  email: boolean;
  whatsapp: boolean;
  sms: boolean;
}

export interface WaterfallPolicy {
  skipWhatsAppIfTabActive: boolean;
  onlyUrgentWhatsApp?: boolean;
  maxWhatsAppPerVisit: number;
}

export interface QuietHoursPolicy {
  enabled: boolean;
  startLocalTime: string;
  endLocalTime: string;
}

export interface ResolvedCommunicationPolicy {
  channelsEnabled: ChannelPolicy;
  waterfallRules: WaterfallPolicy;
  quietHours: QuietHoursPolicy;
  customSender?: {
    emailFromName?: string;
  };
}

export const DEFAULT_COMMUNICATION_POLICY: ResolvedCommunicationPolicy = {
  channelsEnabled: {
    webPush: true,
    email: true,
    whatsapp: true,
    sms: false,
  },
  waterfallRules: {
    skipWhatsAppIfTabActive: true,
    onlyUrgentWhatsApp: false,
    maxWhatsAppPerVisit: WHATSAPP_PER_VISIT,
  },
  quietHours: {
    enabled: false,
    startLocalTime: '20:00',
    endLocalTime: '07:30',
  },
};

@Injectable()
export class CommunicationConfigResolverService {
  private readonly logger = new Logger(CommunicationConfigResolverService.name);

  constructor(private readonly prisma: PrismaService) {}

  /**
   * Resolves effective communication policy by cascading through:
   * Journey Stage -> Service -> Location -> Tenant -> Defaults
   */
  async resolvePolicy(context: {
    tenantId: string;
    locationId?: string;
    serviceId?: string;
    stageTemplateId?: string;
    eventType?: string;
  }): Promise<ResolvedCommunicationPolicy> {
    // 1. Fetch Tenant level config
    const tenant = await this.prisma.tenant.findUnique({
      where: { id: context.tenantId },
      select: { communicationConfig: true },
    });
    const tenantConfig = (tenant?.communicationConfig as any) || {};

    // 2. Fetch Location level config (if locationId provided)
    let locationConfig: any = {};
    if (context.locationId) {
      const loc = await this.prisma.location.findUnique({
        where: { id: context.locationId },
        select: { communicationConfig: true },
      });
      locationConfig = (loc?.communicationConfig as any) || {};
    }

    // 3. Fetch Service level config (if serviceId provided)
    let serviceConfig: any = {};
    if (context.serviceId) {
      const svc = await this.prisma.service.findUnique({
        where: { id: context.serviceId },
        select: { communicationConfig: true },
      });
      serviceConfig = (svc?.communicationConfig as any) || {};
    }

    // 4. Fetch Stage level config (if stageTemplateId provided)
    let stageRules: any = {};
    if (context.stageTemplateId) {
      const step = await this.prisma.flowStepTemplate.findUnique({
        where: { id: context.stageTemplateId },
        select: {
          type: true,
          notificationRules: true,
          notifyCustomerOnActivation: true,
        },
      });
      stageRules = (step?.notificationRules as any) || {};
      // A stage that only sends a message always sends it.
      if (
        step?.notifyCustomerOnActivation === false &&
        step.type !== 'NOTIFICATION'
      ) {
        stageRules.channelsEnabled = {
          webPush: false,
          email: false,
          whatsapp: false,
          sms: false,
        };
      }
    }

    // Deep merge from default -> tenant -> location -> service -> stage
    const base = JSON.parse(JSON.stringify(DEFAULT_COMMUNICATION_POLICY));

    const applyMerge = (target: any, source: any) => {
      if (!source || typeof source !== 'object') return;
      if (source.channelsEnabled) {
        target.channelsEnabled = {
          ...target.channelsEnabled,
          ...source.channelsEnabled,
        };
      }
      if (source.waterfallRules) {
        target.waterfallRules = {
          ...target.waterfallRules,
          ...source.waterfallRules,
        };
      }
      if (source.quietHours) {
        target.quietHours = { ...target.quietHours, ...source.quietHours };
      }
      if (source.customSender) {
        target.customSender = {
          ...target.customSender,
          ...source.customSender,
        };
      }
    };

    applyMerge(base, tenantConfig);

    if (context.eventType) {
      Object.assign(
        base.channelsEnabled,
        messageChannels(tenantConfig, context.eventType),
      );
    }

    // Workspace + per-event choice is the ceiling: branch, service and stage
    // settings may switch a channel off but never back on.
    const ceiling: ChannelPolicy = { ...base.channelsEnabled };

    if (locationConfig.inheritFromParent !== false) {
      applyMerge(base, locationConfig);
    } else if (Object.keys(locationConfig).length > 0) {
      base.channelsEnabled = {
        ...DEFAULT_COMMUNICATION_POLICY.channelsEnabled,
        ...locationConfig.channelsEnabled,
      };
      if (locationConfig.waterfallRules)
        base.waterfallRules = {
          ...DEFAULT_COMMUNICATION_POLICY.waterfallRules,
          ...locationConfig.waterfallRules,
        };
      if (locationConfig.quietHours)
        base.quietHours = {
          ...DEFAULT_COMMUNICATION_POLICY.quietHours,
          ...locationConfig.quietHours,
        };
    }

    if (serviceConfig.inheritFromParent !== false) {
      applyMerge(base, serviceConfig);
    } else if (Object.keys(serviceConfig).length > 0) {
      base.channelsEnabled = {
        ...base.channelsEnabled,
        ...serviceConfig.channelsEnabled,
      };
    }

    if (Object.keys(stageRules).length > 0) {
      applyMerge(base, stageRules);
    }

    for (const ch of Object.keys(ceiling) as (keyof ChannelPolicy)[]) {
      base.channelsEnabled[ch] =
        Boolean(base.channelsEnabled[ch]) && ceiling[ch];
    }

    return base;
  }
}
