import { z } from 'zod';
import { PrismaService } from '../../prisma/prisma.service';
import { DraftsService } from '../drafts/drafts.service';
import { checkHours } from '../../service/service-hours';
import { isTimeZone } from 'class-validator';

// ── ZOD SCHEMAS FOR TOOLS ──────────────────────────────────────────────────
// The limits match the DTOs of the normal pages.

/** An amount in whole currency units, for example 150 for R150. */
const money = z.number().min(0).max(10_000_000);

/** An amount as the person reads it, for example "R 150,00". */
const sayMoney = (minor: number | null, currency?: string | null) =>
  minor
    ? new Intl.NumberFormat('en-ZA', {
        style: 'currency',
        currency: currency || 'ZAR',
      }).format(minor / 100)
    : 'Free';

export const GetLocationDetailsSchema = z.object({
  locationId: z
    .string()
    .optional()
    .describe('Specific location ID or omit for all tenant locations'),
});

export const GetServiceFullConfigSchema = z.object({
  serviceId: z.string().describe('ID of the service to inspect'),
});

export const StageServiceUpdateSchema = z.object({
  serviceId: z.string().describe('ID of the service to update'),
  patch: z
    .object({
      name: z.string().trim().min(1).max(200).optional(),
      description: z.string().max(5000).optional(),
      basePrice: money
        .optional()
        .describe('Base price in standard currency units (e.g. 150)'),
      priceCurrency: z
        .string()
        .regex(/^[A-Z]{3}$/)
        .optional(),
      paymentMode: z
        .enum([
          'NONE',
          'BOOKING_ONLY',
          'CHECKIN_ONLY',
          'CHECKOUT_ONLY',
          'SPLIT_DEPOSIT',
          'COUNTER_ONLY',
        ])
        .optional(),
      requiresPayment: z.boolean().optional(),
      allowOfflinePayment: z.boolean().optional(),
      expectedDuration: z
        .number()
        .int()
        .min(1)
        .max(1440)
        .optional()
        .describe('Estimated service duration in minutes'),
      bufferDuration: z.number().int().min(0).max(1440).optional(),
      concurrentSlots: z.number().int().min(1).max(500).optional(),
      maxOverdueMinutes: z
        .number()
        .int()
        .min(0)
        .max(10_080)
        .optional()
        .describe('Overdue threshold SLA limit in minutes'),
      allowAppointments: z.boolean().optional(),
      allowProviderSelection: z.boolean().optional(),
      requireManualCheckIn: z.boolean().optional(),
      appointmentGranularityMins: z.number().int().min(1).max(1440).optional(),
      useLocationHours: z.boolean().optional(),
      slaPolicyId: z.string().nullable().optional(),
    })
    .describe('Fields to update on the service'),
  changeSummary: z
    .string()
    .describe('Plain English explanation of what is changing and why'),
});

export const StageCatalogBatchMutationSchema = z.object({
  serviceId: z.string().describe('Service ID that owns the catalog'),
  operations: z
    .array(
      z.object({
        action: z.enum([
          'add',
          'update',
          'toggle_stock',
          'price_adjust_pct',
          'price_adjust_flat',
          'remove',
        ]),
        itemId: z.string().optional(),
        name: z.string().optional(),
        category: z.string().optional(),
        price: z
          .number()
          .optional()
          .describe('Price in standard units (e.g. 55 for R55)'),
        inStock: z.boolean().optional(),
        description: z.string().optional(),
      }),
    )
    .min(1)
    .max(200)
    .refine(
      (ops) =>
        ops.every(
          (op) =>
            op.action.startsWith('price_adjust') ||
            op.price === undefined ||
            money.safeParse(op.price).success,
        ),
      'A price must be 0 or more',
    )
    .refine(
      (ops) => ops.every((op) => op.action !== 'add' || op.name?.trim()),
      'A new item needs a name',
    )
    .describe('List of item catalog mutations to apply'),
  changeSummary: z.string().describe('Summary of the catalog modifications'),
});

export const StageBulkPricingAdjustmentSchema = z.object({
  serviceIds: z
    .array(z.string())
    .min(1)
    .max(500)
    .describe('List of service IDs to adjust'),
  adjustmentType: z
    .enum(['percent', 'flat'])
    .describe('Percent (e.g. 10 for +10%) or flat amount'),
  value: z
    .number()
    .min(-1_000_000)
    .max(1_000_000)
    .describe('Value to adjust by (+10, -5, etc.)'),
  applyTo: z.enum(['base_price', 'catalog_items', 'both']).default('both'),
  changeSummary: z.string().describe('Summary of the pricing adjustment'),
});

export const StageLocationUpdateSchema = z.object({
  locationId: z.string().describe('Location ID to update'),
  patch: z.object({
    name: z.string().trim().min(1).max(200).optional(),
    address: z.string().max(500).optional(),
    city: z.string().max(200).optional(),
    timezone: z
      .string()
      .refine(isTimeZone, 'Use a time zone name such as Africa/Johannesburg')
      .optional(),
    checkinRadiusMeters: z.number().min(0).max(50000).optional(),
    businessHours: z.any().optional(),
    exceptionDates: z.any().optional(),
  }),
  changeSummary: z.string().describe('Summary of location changes'),
});

export const GetJourneyFlowSchema = z.object({
  serviceId: z.string().optional().describe('Service ID to inspect flow for'),
  flowId: z.string().optional().describe('Direct Flow ID'),
});

export const StageJourneyFlowMutationSchema = z.object({
  serviceId: z
    .string()
    .optional()
    .describe('Service ID that owns the journey flow'),
  flowId: z
    .string()
    .optional()
    .describe('Journey Flow ID (if editing an existing flow)'),
  stages: z
    .array(
      z.object({
        id: z.string().optional(),
        name: z
          .string()
          .describe('Stage name (e.g. Check-in, Consultation, Pickup)'),
        order: z.number().describe('Step order starting at 1'),
        description: z.string().optional(),
        type: z
          .enum([
            'SERVICE',
            'CHECKPOINT',
            'COLLECTION',
            'WAITING_PERIOD',
            'NOTIFICATION',
            'PAYMENT',
            'FORM',
          ])
          .default('SERVICE'),
        trigger: z
          .enum([
            'AUTOMATIC',
            'MANUAL_STAFF',
            'MANUAL_CUSTOMER',
            'SCHEDULED',
            'CONDITION',
          ])
          .default('MANUAL_STAFF'),
        requiresQrScan: z.boolean().default(false),
        requiresStaffAction: z.boolean().default(true),
      }),
    )
    .describe('Stages in sequence'),
  changeSummary: z.string().describe('Summary of journey changes'),
});

export const GetWhatsAppTemplatesSchema = z.object({
  category: z.string().optional().describe('Optional category filter'),
});

export const StageWhatsAppTemplateUpdateSchema = z.object({
  templateId: z.string().describe('Template ID to update'),
  patch: z.object({
    name: z.string().optional(),
    content: z
      .string()
      .optional()
      .describe('Template text content with placeholders e.g. {{1}}'),
    active: z.boolean().optional(),
  }),
  changeSummary: z.string().describe('Summary of template update'),
});

export const StageResourceUpdateSchema = z.object({
  action: z.enum(['create', 'update', 'delete']),
  resourceId: z.string().optional(),
  patch: z
    .object({
      name: z.string().optional(),
      type: z.string().optional(),
      locationId: z.string().optional(),
      status: z.string().optional(),
    })
    .default({}),
  changeSummary: z.string().describe('Summary of resource update'),
});

const NOTHING_TO_CHANGE =
  'None of the given fields can be changed here, so nothing was prepared. Tell the user, and point them to the matching page.';

// ── TOOL EXECUTORS ─────────────────────────────────────────────────────────

export class OperationsTools {
  constructor(
    private readonly prisma: PrismaService,
    private readonly draftsService: DraftsService,
  ) {}

  async getLocationDetails(
    tenantId: string,
    args: z.infer<typeof GetLocationDetailsSchema>,
  ) {
    if (args.locationId) {
      const loc = await this.prisma.location.findFirst({
        where: { id: args.locationId, tenantId },
        include: {
          services: {
            select: {
              id: true,
              name: true,
              basePrice: true,
              expectedDuration: true,
            },
          },
        },
      });
      return loc || { error: 'Location not found' };
    }

    return this.prisma.location.findMany({
      where: { tenantId },
      include: {
        services: { select: { id: true, name: true, basePrice: true } },
      },
    });
  }

  async getServiceFullConfig(
    tenantId: string,
    args: z.infer<typeof GetServiceFullConfigSchema>,
  ) {
    const service = await this.prisma.service.findFirst({
      where: { id: args.serviceId, tenantId },
      include: {
        location: { select: { id: true, name: true, timezone: true } },
      },
    });

    if (!service) {
      return { error: `Service ${args.serviceId} not found` };
    }

    const catalog = await this.prisma.serviceCatalog.findFirst({
      where: { serviceId: args.serviceId, tenantId },
      include: { items: { orderBy: { sortOrder: 'asc' } } },
    });

    return {
      service: {
        id: service.id,
        name: service.name,
        description: service.description,
        locationId: service.locationId,
        locationName: service.location?.name,
        basePrice: service.basePrice !== null ? service.basePrice / 100 : null,
        priceCurrency: service.priceCurrency,
        paymentMode: service.paymentMode,
        requiresPayment: service.requiresPayment,
        allowOfflinePayment: service.allowOfflinePayment,
        expectedDuration: service.expectedDuration,
        maxOverdueMinutes: service.maxOverdueMinutes,
        allowAppointments: service.allowAppointments,
        allowProviderSelection: service.allowProviderSelection,
        requireManualCheckIn: service.requireManualCheckIn,
        appointmentGranularityMins: service.appointmentGranularityMins,
        useLocationHours: service.useLocationHours,
        slaPolicyId: service.slaPolicyId,
        formConfig: service.formConfig,
      },
      catalog: catalog
        ? {
            id: catalog.id,
            name: catalog.name,
            items: catalog.items.map((item) => ({
              id: item.id,
              name: item.name,
              category: item.category,
              price: item.unitPrice / 100,
              inStock: item.isAvailable,
              description: item.description,
            })),
          }
        : null,
    };
  }

  async stageServiceUpdate(
    tenantId: string,
    userId: string,
    threadId: string,
    args: z.infer<typeof StageServiceUpdateSchema>,
  ) {
    const current = await this.prisma.service.findFirst({
      where: { id: args.serviceId, tenantId },
    });

    if (!current) {
      return { error: `Service ${args.serviceId} not found` };
    }

    const beforeSnapshot: any = {};
    const proposedPatch: any = {};
    const diffSummary: any[] = [];

    // Map basePrice to cents
    for (const [key, val] of Object.entries(args.patch)) {
      if (val !== undefined) {
        if (key === 'basePrice') {
          const cents = val !== null ? Math.round(Number(val) * 100) : null;
          beforeSnapshot[key] = current.basePrice;
          proposedPatch[key] = cents;
          diffSummary.push({
            field: 'basePrice',
            humanLabel: 'Base Service Price',
            before: sayMoney(current.basePrice, current.priceCurrency),
            after: sayMoney(
              cents,
              args.patch.priceCurrency ?? current.priceCurrency,
            ),
          });
        } else {
          beforeSnapshot[key] = (current as any)[key];
          proposedPatch[key] = val;
          diffSummary.push({
            field: key,
            humanLabel: key,
            before: (current as any)[key],
            after: val,
          });
        }
      }
    }

    if (diffSummary.length === 0) return { error: NOTHING_TO_CHANGE };
    if (args.patch.slaPolicyId) {
      const owned = await this.prisma.slaPolicy.count({
        where: { id: args.patch.slaPolicyId, tenantId },
      });
      if (!owned) return { error: 'That waiting-time rule does not exist.' };
    }

    // Impact analysis: check active visits today & upcoming appointments (tenant-scoped)
    const [activeVisitsCount, upcomingAppointmentsCount] = await Promise.all([
      this.prisma.visit.count({
        where: {
          tenantId,
          serviceId: args.serviceId,
          currentState: { in: ['WAITING', 'IN_SERVICE', 'CREATED'] as any },
        },
      }),
      this.prisma.appointment.count({
        where: {
          tenantId,
          serviceId: args.serviceId,
          status: 'SCHEDULED',
          scheduledStart: { gte: new Date() },
        },
      }),
    ]);

    const impactAnalysis = {
      activeVisitsNow: activeVisitsCount,
      upcomingAppointments: upcomingAppointmentsCount,
      summary: `${activeVisitsCount} active visits in queue, ${upcomingAppointmentsCount} scheduled appointments`,
    };

    const draft = await this.draftsService.createDraft({
      tenantId,
      userId,
      threadId,
      toolName: 'stage_service_update',
      entityType: 'service',
      entityId: args.serviceId,
      beforeSnapshot,
      proposedPatch,
      diffSummary,
      impactAnalysis,
    });

    return {
      draftId: draft.id,
      status: 'PENDING',
      entityType: 'service',
      entityId: args.serviceId,
      diffSummary,
      impactAnalysis,
      changeSummary: args.changeSummary,
      message:
        'Draft staged successfully. Requires user confirmation or Apply to Form.',
    };
  }

  async stageCatalogBatchMutation(
    tenantId: string,
    userId: string,
    threadId: string,
    args: z.infer<typeof StageCatalogBatchMutationSchema>,
  ) {
    const diffSummary = args.operations.map((op) => ({
      field: 'catalogItem',
      humanLabel: `${op.action.toUpperCase()} Item: ${op.name || op.itemId}`,
      action: op.action,
      details: op,
    }));

    const draft = await this.draftsService.createDraft({
      tenantId,
      userId,
      threadId,
      toolName: 'stage_catalog_batch_mutation',
      entityType: 'catalog',
      entityId: args.serviceId,
      proposedPatch: {
        serviceId: args.serviceId,
        operations: args.operations,
      },
      diffSummary,
    });

    return {
      draftId: draft.id,
      status: 'PENDING',
      entityType: 'catalog',
      entityId: args.serviceId,
      diffSummary,
      changeSummary: args.changeSummary,
      message:
        'Catalog mutations staged successfully. Review and confirm to commit to database.',
    };
  }

  async stageBulkPricingAdjustment(
    tenantId: string,
    userId: string,
    threadId: string,
    args: z.infer<typeof StageBulkPricingAdjustmentSchema>,
  ) {
    const diffSummary = [
      {
        field: 'bulkPricing',
        humanLabel: `Adjust ${args.applyTo} by ${args.adjustmentType === 'percent' ? `${args.value}%` : `R${args.value}`}`,
        servicesTargeted: args.serviceIds.length,
      },
    ];

    const draft = await this.draftsService.createDraft({
      tenantId,
      userId,
      threadId,
      toolName: 'stage_bulk_pricing_adjustment',
      proposedPatch: args,
      diffSummary,
    });

    return {
      draftId: draft.id,
      status: 'PENDING',
      diffSummary,
      changeSummary: args.changeSummary,
      message:
        'Bulk pricing adjustment staged. Click Confirm to apply across selected services.',
    };
  }

  async stageLocationUpdate(
    tenantId: string,
    userId: string,
    threadId: string,
    args: z.infer<typeof StageLocationUpdateSchema>,
  ) {
    const current = await this.prisma.location.findFirst({
      where: { id: args.locationId, tenantId },
    });

    if (!current) {
      return { error: `Location ${args.locationId} not found` };
    }

    checkHours(args.patch.businessHours);

    const beforeSnapshot: any = {};
    const diffSummary: any[] = [];

    for (const [key, val] of Object.entries(args.patch)) {
      if (val !== undefined) {
        beforeSnapshot[key] = (current as any)[key];
        diffSummary.push({
          field: key,
          humanLabel: key,
          before: (current as any)[key],
          after: val,
        });
      }
    }
    if (diffSummary.length === 0) return { error: NOTHING_TO_CHANGE };

    const draft = await this.draftsService.createDraft({
      tenantId,
      userId,
      threadId,
      toolName: 'stage_location_update',
      entityType: 'location',
      entityId: args.locationId,
      beforeSnapshot,
      proposedPatch: args.patch,
      diffSummary,
    });

    return {
      draftId: draft.id,
      status: 'PENDING',
      entityType: 'location',
      entityId: args.locationId,
      diffSummary,
      changeSummary: args.changeSummary,
      message: 'Location updates staged. Review diff and confirm to commit.',
    };
  }

  async getJourneyFlow(
    tenantId: string,
    args: z.infer<typeof GetJourneyFlowSchema>,
  ) {
    const flow = await this.prisma.serviceFlow.findFirst({
      where: {
        tenantId,
        ...(args.serviceId ? { serviceId: args.serviceId } : {}),
        ...(args.flowId ? { id: args.flowId } : {}),
      },
      include: {
        steps: { orderBy: { stepOrder: 'asc' } },
        service: { select: { id: true, name: true } },
      },
    });

    if (!flow) {
      return { message: 'No journey flow configured for this service yet' };
    }

    return {
      flowId: flow.id,
      name: flow.name,
      serviceName: flow.service?.name,
      steps: flow.steps.map((s) => ({
        id: s.id,
        order: s.stepOrder,
        name: s.name,
        description: s.description,
        type: s.type,
        trigger: s.trigger,
        requiresQrScan: s.requiresQrScan,
        requiresStaffAction: s.requiresStaffAction,
      })),
    };
  }

  async stageJourneyFlowMutation(
    tenantId: string,
    userId: string,
    threadId: string,
    args: z.infer<typeof StageJourneyFlowMutationSchema>,
  ) {
    let targetServiceId = args.serviceId;
    let targetFlowId = args.flowId;

    if (!targetServiceId && targetFlowId) {
      const flow = await this.prisma.serviceFlow.findFirst({
        where: { id: targetFlowId, tenantId },
        select: { id: true, serviceId: true },
      });
      if (flow?.serviceId) targetServiceId = flow.serviceId;
    } else if (!targetFlowId && targetServiceId) {
      const flow = await this.prisma.serviceFlow.findFirst({
        where: { serviceId: targetServiceId, tenantId },
        select: { id: true, serviceId: true },
      });
      if (flow) targetFlowId = flow.id;
    }

    const diffSummary = args.stages.map((st) => ({
      field: 'journeyStage',
      humanLabel: `Stage ${st.order}: ${st.name}`,
      details: st,
    }));

    const draft = await this.draftsService.createDraft({
      tenantId,
      userId,
      threadId,
      toolName: 'stage_journey_flow_mutation',
      entityType: 'journey',
      entityId: targetFlowId || targetServiceId || 'journey',
      proposedPatch: {
        flowId: targetFlowId,
        serviceId: targetServiceId,
        stages: args.stages,
      },
      diffSummary,
    });

    return {
      draftId: draft.id,
      status: 'PENDING',
      entityType: 'journey',
      entityId: targetFlowId || targetServiceId,
      diffSummary,
      changeSummary: args.changeSummary,
      message:
        'Journey flow changes staged. Click Confirm to apply to the active flow.',
    };
  }

  async getWhatsAppTemplates(
    tenantId: string,
    args: z.infer<typeof GetWhatsAppTemplatesSchema>,
  ) {
    return this.prisma.whatsAppTemplate.findMany({
      where: {
        OR: [{ tenantId }, { tenantId: null }],
        active: true,
        ...(args.category
          ? { key: { contains: args.category, mode: 'insensitive' } }
          : {}),
      },
      select: {
        id: true,
        key: true,
        name: true,
        content: true,
        active: true,
      },
      take: 25,
    });
  }

  async stageWhatsAppTemplateUpdate(
    tenantId: string,
    userId: string,
    threadId: string,
    args: z.infer<typeof StageWhatsAppTemplateUpdateSchema>,
  ) {
    const current = await this.prisma.whatsAppTemplate.findFirst({
      where: { id: args.templateId, tenantId },
    });

    if (!current) {
      return { error: 'WhatsApp template not found in this workspace.' };
    }

    const diffSummary = [
      {
        field: 'whatsAppContent',
        humanLabel: `Update WhatsApp Template "${current.name}"`,
        before: current.content,
        after: args.patch.content ?? current.content,
      },
    ];

    const draft = await this.draftsService.createDraft({
      tenantId,
      userId,
      threadId,
      toolName: 'stage_whatsapp_template_update',
      entityType: 'whatsapp_template',
      entityId: args.templateId,
      beforeSnapshot: {
        content: current.content,
        name: current.name,
        active: current.active,
      },
      proposedPatch: {
        templateId: args.templateId,
        patch: args.patch,
      },
      diffSummary,
    });

    return {
      draftId: draft.id,
      status: 'PENDING',
      diffSummary,
      changeSummary: args.changeSummary,
      message: 'WhatsApp template copy staged. Review and confirm to save.',
    };
  }

  async stageResourceUpdate(
    tenantId: string,
    userId: string,
    threadId: string,
    args: z.infer<typeof StageResourceUpdateSchema>,
  ) {
    const diffSummary = [
      {
        field: 'resource',
        humanLabel: `${args.action.toUpperCase()} Resource: ${args.patch?.name || args.resourceId}`,
        action: args.action,
        details: args.patch,
      },
    ];

    const draft = await this.draftsService.createDraft({
      tenantId,
      userId,
      threadId,
      toolName: 'stage_resource_update',
      entityId: args.resourceId,
      proposedPatch: args,
      diffSummary,
    });

    return {
      draftId: draft.id,
      status: 'PENDING',
      diffSummary,
      changeSummary: args.changeSummary,
      message: 'Resource updates staged. Review diff and confirm.',
    };
  }
}
