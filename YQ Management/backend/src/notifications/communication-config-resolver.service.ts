import { Injectable, Logger } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';

export interface ChannelPolicy {
  liveSocket: boolean;
  webPush: boolean;
  email: boolean;
  whatsapp: boolean;
  sms: boolean;
}

export interface WaterfallPolicy {
  skipWhatsAppIfTabActive: boolean;
  onlyUrgentWhatsApp?: boolean;
  tabHeartbeatThresholdSeconds: number;
  maxWhatsAppPerVisit: number;
  dailySpendCapUsd: number;
}

export interface QuietHoursPolicy {
  enabled: boolean;
  startLocalTime: string;
  endLocalTime: string;
  allowUrgentTurnCallsDuringQuietHours: boolean;
}

export interface ResolvedCommunicationPolicy {
  channelsEnabled: ChannelPolicy;
  waterfallRules: WaterfallPolicy;
  quietHours: QuietHoursPolicy;
  customSender?: {
    emailFromName?: string;
    emailFromAddress?: string;
    emailReplyTo?: string;
  };
}

/** Maps runtime NotificationOrchestrator events to Matrix OP_01..OP_16 IDs */
export const EVENT_TO_MATRIX_ID: Record<string, string> = {
  APPOINTMENT_BOOKED: 'OP_01',
  APPOINTMENT_RESCHEDULED: 'OP_01',
  WAITLIST_OFFER: 'OP_01',
  RECEPTIONIST_PHONE_BOOKING: 'OP_02',
  APPOINTMENT_REMINDER_24H: 'OP_03',
  APPOINTMENT_REMINDER_2H: 'OP_04',
  APPOINTMENT_LATE_NUDGE: 'OP_04',
  DOCTOR_DELAY_CASCADE: 'OP_05',
  WALK_IN_CHECKIN: 'OP_06',
  VISIT_STARTED: 'OP_08',
  STAGE_TRANSITION: 'OP_08',
  FORM_REQUIRED: 'OP_09',
  PAYMENT_REQUIRED: 'OP_10',
  TICKET_CALLED: 'OP_11',
  VISIT_CANCELLED: 'OP_14',
  VISIT_MISSED: 'OP_14',
  INVOICE_RECEIPT: 'OP_15',
  VISIT_COMPLETED_REVIEW: 'OP_15',
  NEGATIVE_REVIEW: 'OP_16',
};

/**
 * For senders that message WhatsApp directly (cron reminders, delay alerts,
 * surveys): does the workspace allow WhatsApp for this matrix event?
 */
export function matrixAllowsWhatsApp(
  communicationConfig: unknown,
  matrixId: string,
): boolean {
  const cfg = (communicationConfig || {}) as any;
  return (
    cfg.channelsEnabled?.whatsapp !== false &&
    cfg.eventOverrides?.[matrixId]?.channels?.whatsapp !== false
  );
}

export const DEFAULT_COMMUNICATION_POLICY: ResolvedCommunicationPolicy = {
  channelsEnabled: {
    liveSocket: true,
    webPush: true,
    email: true,
    whatsapp: true,
    sms: false,
  },
  waterfallRules: {
    skipWhatsAppIfTabActive: true,
    onlyUrgentWhatsApp: false,
    tabHeartbeatThresholdSeconds: 30,
    maxWhatsAppPerVisit: 2,
    dailySpendCapUsd: 10.0,
  },
  quietHours: {
    enabled: false,
    startLocalTime: '20:00',
    endLocalTime: '07:30',
    allowUrgentTurnCallsDuringQuietHours: true,
  },
};

/**
 * The Journey Builder (frontend `lib/journey-stage.ts`) saves a stage's
 * waterfall as `notificationRules.waterfallCondition`, but the orchestrator
 * only reads `waterfallRules`. Translate it so stage overrides take effect.
 * An explicit `waterfallRules.skipWhatsAppIfTabActive` wins.
 * ONLY_IF_PUSH_FAILS has no runtime equivalent yet; it keeps the tab gate.
 */
export function mapStageWaterfallCondition(rules: any): any {
  const condition = rules?.waterfallCondition;
  if (
    !['ALWAYS', 'ONLY_IF_TAB_DISCONNECTED', 'ONLY_IF_PUSH_FAILS'].includes(
      condition,
    ) ||
    typeof rules.waterfallRules?.skipWhatsAppIfTabActive === 'boolean'
  ) {
    return rules;
  }
  return {
    ...rules,
    waterfallRules: {
      ...rules.waterfallRules,
      skipWhatsAppIfTabActive: condition !== 'ALWAYS',
    },
  };
}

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
        select: { notificationRules: true, notifyCustomerOnActivation: true },
      });
      stageRules = (step?.notificationRules as any) || {};
      stageRules = mapStageWaterfallCondition(stageRules);
      if (step?.notifyCustomerOnActivation === false) {
        // Explicitly disabled customer notification for this step
        stageRules.channelsEnabled = {
          liveSocket: false,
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
      if (source.inheritFromParent === false) {
        // Hard override if explicitly not inheriting
      }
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

    // Apply per-event Communication Matrix override (OP_01..OP_16) if configured
    const matrixId = context.eventType
      ? EVENT_TO_MATRIX_ID[context.eventType] || context.eventType
      : undefined;
    const eventOverride = matrixId
      ? tenantConfig?.eventOverrides?.[matrixId]
      : undefined;
    if (eventOverride?.channels) {
      const ch = eventOverride.channels;
      base.channelsEnabled = {
        liveSocket:
          ch.socket ?? ch.liveSocket ?? base.channelsEnabled.liveSocket,
        webPush: ch.webPush ?? base.channelsEnabled.webPush,
        email: ch.email ?? base.channelsEnabled.email,
        whatsapp: ch.whatsapp ?? base.channelsEnabled.whatsapp,
        sms: ch.sms ?? base.channelsEnabled.sms,
      };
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
