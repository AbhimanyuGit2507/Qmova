import {
  Injectable,
  NotFoundException,
  ConflictException,
  BadRequestException,
  Logger,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { SubscriptionService } from '../subscription/subscription.service';
import { CreateFlowDto } from './dto/create-flow.dto';
import { UpdateFlowDto } from './dto/update-flow.dto';
import { CreateStepDto } from './dto/create-step.dto';
import { UpdateStepDto } from './dto/update-step.dto';

@Injectable()
export class ServiceFlowService {
  private readonly logger = new Logger(ServiceFlowService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly subscriptionService: SubscriptionService,
  ) {}

  // ── Flow CRUD ───────────────────────────────────────────────────────────────

  async createFlow(tenantId: string, dto: CreateFlowDto) {
    // Check if flow already exists for this service (only if serviceId is provided)
    if (dto.serviceId) {
      const existing = await this.prisma.serviceFlow.findUnique({
        where: { serviceId: dto.serviceId },
      });
      if (existing) {
        throw new ConflictException(
          `A flow already exists for service ${dto.serviceId}. Use updateFlow or deleteFlow first.`,
        );
      }
    }
    const created = await this.prisma.serviceFlow.create({
      data: {
        tenantId,
        serviceId: dto.serviceId, // undefined if not provided
        name: dto.name,
        description: dto.description,
        isActive: dto.isActive ?? true,
        allowPartialCompletion: dto.allowPartialCompletion ?? false,
        paymentTiming: dto.paymentTiming ?? 'CHECKIN',
        checkinPayMode: dto.checkinPayMode ?? 'COUNTER_ONLY',
        autoSendInvoice: dto.autoSendInvoice ?? false,
        allowUnpaidCheckout: dto.allowUnpaidCheckout ?? false,
      },
    });
    await this.ensureBookends(created.id);
    return this.prisma.serviceFlow.findUnique({
      where: { id: created.id },
      include: { steps: { orderBy: { stepOrder: 'asc' } } },
    });
  }

  /**
   * Ensures the terminal CHECK_OUT stage exists.
   * CHECK_IN is an optional intake gate that can be added or deleted by the tenant.
   */
  async ensureBookends(flowId: string) {
    const steps = await this.prisma.flowStepTemplate.findMany({
      where: { flowId },
      orderBy: { stepOrder: 'asc' },
    });
    const checkOut = steps.find((s) => s.type === 'CHECK_OUT');
    const middleMax = steps
      .filter((s) => s.type !== 'CHECK_OUT')
      .reduce((m, s) => Math.max(m, s.stepOrder), 0);

    if (!checkOut) {
      await this.prisma.flowStepTemplate.create({
        data: {
          flowId,
          stepOrder: middleMax + 1,
          name: 'Completed Stage',
          description:
            'Staff or customer completes the visit — journey finished.',
          type: 'CHECK_OUT',
          trigger: 'MANUAL_STAFF',
          isSystem: true,
          requiresQrScan: false,
          notifyCustomerOnActivation: false,
        },
      });
    } else if (checkOut.stepOrder <= middleMax) {
      await this.prisma.flowStepTemplate.update({
        where: { id: checkOut.id },
        data: { stepOrder: middleMax + 1 },
      });
    }
  }

  async getAllFlows(tenantId: string) {
    return this.prisma.serviceFlow.findMany({
      where: { tenantId },
      include: {
        service: true,
        steps: {
          orderBy: { stepOrder: 'asc' },
        },
      },
      orderBy: { createdAt: 'desc' },
    });
  }

  async getFlowByServiceId(tenantId: string, serviceId: string) {
    let flow = await this.prisma.serviceFlow.findUnique({
      where: { serviceId },
      include: {
        steps: {
          orderBy: { stepOrder: 'asc' },
          include: { transitions: true },
        },
      },
    });
    if (!flow || flow.tenantId !== tenantId) return null;

    // Self-healing for legacy flows — ensure terminal completed stage exists
    const hasCheckOut = flow.steps.some((s) => s.type === 'CHECK_OUT');
    if (!hasCheckOut) {
      await this.ensureBookends(flow.id);
      flow = await this.prisma.serviceFlow.findUnique({
        where: { serviceId },
        include: {
          steps: {
            orderBy: { stepOrder: 'asc' },
            include: { transitions: true },
          },
        },
      });
    }

    return flow;
  }

  async getFlowWithSteps(tenantId: string, flowId: string) {
    let flow = await this.prisma.serviceFlow.findUnique({
      where: { id: flowId },
      include: {
        steps: {
          orderBy: { stepOrder: 'asc' },
          include: { transitions: true },
        },
        service: {
          select: {
            id: true,
            name: true,
            allowAppointments: true,
            enableCatalog: true,
            communicationConfig: true,
          },
        },
      },
    });
    if (!flow || flow.tenantId !== tenantId)
      throw new NotFoundException('Flow not found');

    // Self-healing for legacy flows — ensure terminal completed stage exists
    const hasCheckOut = flow.steps.some((s) => s.type === 'CHECK_OUT');
    if (!hasCheckOut) {
      await this.ensureBookends(flow.id);
      flow = await this.prisma.serviceFlow.findUnique({
        where: { id: flowId },
        include: {
          steps: {
            orderBy: { stepOrder: 'asc' },
            include: { transitions: true },
          },
          service: {
            select: {
              id: true,
              name: true,
              allowAppointments: true,
              enableCatalog: true,
              communicationConfig: true,
            },
          },
        },
      });
    }

    return flow;
  }

  async updateFlow(tenantId: string, flowId: string, dto: UpdateFlowDto) {
    const flow = await this.prisma.serviceFlow.findUnique({
      where: { id: flowId },
    });
    if (!flow || flow.tenantId !== tenantId)
      throw new NotFoundException('Flow not found');

    const { serviceId, ...rest } = dto;

    // Allow linking an orphaned flow (serviceId null → a real serviceId)
    // but never allow re-linking an already-linked flow (would break 1:1 constraint).
    const updateData: any = { ...rest };
    if (serviceId) {
      if (flow.serviceId && flow.serviceId !== serviceId) {
        throw new BadRequestException(
          'Cannot change the linked service. Delete this flow and create a new one for the target service.',
        );
      }
      if (!flow.serviceId) {
        // Verify the target service belongs to this tenant and has no existing flow
        const existing = await this.prisma.serviceFlow.findUnique({
          where: { serviceId },
        });
        if (existing && existing.id !== flowId) {
          throw new ConflictException('That service already has a flow.');
        }
        updateData.serviceId = serviceId;
      }
    }

    await this.ensureBookends(flowId);
    return this.prisma.serviceFlow.update({
      where: { id: flowId },
      data: updateData,
      include: {
        steps: { orderBy: { stepOrder: 'asc' } },
        service: { select: { id: true, name: true } },
      },
    });
  }

  async deleteFlow(tenantId: string, flowId: string) {
    const flow = await this.prisma.serviceFlow.findUnique({
      where: { id: flowId },
    });
    if (!flow || flow.tenantId !== tenantId)
      throw new NotFoundException('Flow not found');
    await this.prisma.serviceFlow.delete({ where: { id: flowId } });
  }

  async duplicateFlow(tenantId: string, flowId: string) {
    const flow = await this.prisma.serviceFlow.findUnique({
      where: { id: flowId },
      include: { steps: { include: { transitions: true } } },
    });
    if (!flow || flow.tenantId !== tenantId)
      throw new NotFoundException('Flow not found');
    // Create new flow without linking to a service (user picks service after)
    const newFlow = await this.prisma.serviceFlow.create({
      data: {
        tenantId,
        serviceId: null, // placeholder — user must update
        name: `${flow.name} (Copy)`,
        description: flow.description,
        isActive: false,
        allowPartialCompletion: flow.allowPartialCompletion,
        paymentTiming: flow.paymentTiming,
        checkinPayMode: flow.checkinPayMode,
        autoSendInvoice: flow.autoSendInvoice,
        allowUnpaidCheckout: flow.allowUnpaidCheckout,
      },
    });
    // Duplicate steps
    const stepIdMap = new Map<string, string>();
    for (const step of flow.steps) {
      const newStep = await this.prisma.flowStepTemplate.create({
        data: {
          flowId: newFlow.id,
          stepOrder: step.stepOrder,
          name: step.name,
          description: step.description,
          type: step.type,
          trigger: step.trigger,
          serviceId: step.serviceId,
          queueId: step.queueId,
          isOptional: step.isOptional,
          isRepeatable: step.isRepeatable,
          requiresQrScan: step.requiresQrScan,
          requiresStaffAction: step.requiresStaffAction,
          prerequisites: step.prerequisites ?? undefined,
          deferredByDays: step.deferredByDays ?? undefined,
          deferredByHours: step.deferredByHours ?? undefined,
          expiresAfterDays: step.expiresAfterDays ?? undefined,
          expiresAfterHours: step.expiresAfterHours ?? undefined,
          entitlementUnit: step.entitlementUnit ?? undefined,
          entitlementFixed: step.entitlementFixed ?? undefined,
          entitlementFormula: step.entitlementFormula ?? undefined,
          allowPartialRedemption: step.allowPartialRedemption,
          preventDoubleRedemption: step.preventDoubleRedemption,
          customerInstruction: step.customerInstruction ?? undefined,
          staffInstruction: step.staffInstruction ?? undefined,
          locationDescription: step.locationDescription ?? undefined,
          floorNumber: step.floorNumber ?? undefined,
          roomNumber: step.roomNumber ?? undefined,
          buildingWing: step.buildingWing ?? undefined,
          mapImageUrl: step.mapImageUrl ?? undefined,
          notifyCustomerOnActivation: step.notifyCustomerOnActivation,
          notificationTemplate: step.notificationTemplate ?? undefined,
          notifyStaffOnActivation: step.notifyStaffOnActivation,
          stepPrice: step.stepPrice ?? undefined,
          stepPriceCurrency: step.stepPriceCurrency,
          isPriceVariable: step.isPriceVariable,
          outcomeOptions: step.outcomeOptions ?? undefined,
          isSystem: step.isSystem,
          category: step.category ?? undefined,
          customerView: step.customerView ?? undefined,
          formConfig: step.formConfig ?? undefined,
          notificationRules: step.notificationRules ?? undefined,
          allowedStaffRoles: step.allowedStaffRoles ?? [],
          expectedDuration: step.expectedDuration ?? undefined,
          bufferDuration: step.bufferDuration ?? undefined,
          concurrentSlots: step.concurrentSlots ?? undefined,
          orderItems: step.orderItems ?? undefined,
          orderMultiSelect: step.orderMultiSelect,
          orderShowPrices: step.orderShowPrices,
          orderCatalogId: step.orderCatalogId ?? undefined,
        },
      });
      stepIdMap.set(step.id, newStep.id);
    }

    // Clone transitions between duplicated steps
    const transitions = await this.prisma.flowStepTransition.findMany({
      where: { flowId },
    });
    for (const tr of transitions) {
      const fromStepId = stepIdMap.get(tr.fromStepId);
      const toStepId = tr.toStepId ? stepIdMap.get(tr.toStepId) : undefined;
      if (fromStepId) {
        await this.prisma.flowStepTransition.create({
          data: {
            flowId: newFlow.id,
            fromStepId,
            toStepId: toStepId ?? null,
            condition: tr.condition ?? undefined,
            label: tr.label,
            priority: tr.priority,
            isDefault: tr.isDefault,
          },
        });
      }
    }
    return this.getFlowWithSteps(tenantId, newFlow.id);
  }

  // ── Step CRUD ───────────────────────────────────────────────────────────────

  async createStep(tenantId: string, flowId: string, dto: CreateStepDto) {
    const flow = await this.prisma.serviceFlow.findUnique({
      where: { id: flowId },
    });
    if (!flow || flow.tenantId !== tenantId)
      throw new NotFoundException('Flow not found');

    const { transitions, ...stepData } = dto;
    if (stepData.type === 'CHECK_OUT') {
      throw new BadRequestException(
        'Completed stage (Check-out) is the final stage and cannot be duplicated.',
      );
    }
    if (stepData.type === 'PAYMENT') {
      throw new BadRequestException(
        'Payment is configured at check-in or check-out on the flow, not as a separate stage.',
      );
    }

    if (
      (stepData.type as string) !== 'CHECK_IN' &&
      (stepData.type as string) !== 'CHECK_OUT'
    ) {
      const intermediateStepsCount = await this.prisma.flowStepTemplate.count({
        where: {
          flowId,
          type: { notIn: ['CHECK_IN', 'CHECK_OUT'] },
        },
      });
      await this.subscriptionService.checkLimit(
        tenantId,
        'stages',
        intermediateStepsCount,
      );
    }

    await this.ensureBookends(flowId);

    const step = await this.prisma.flowStepTemplate.create({
      data: {
        flowId,
        ...stepData,
        stepOrder: stepData.type === 'CHECK_IN' ? 0 : stepData.stepOrder,
        customerView: (stepData.customerView ?? undefined) as any,
        type: (stepData.type as any) ?? 'SERVICE',
        trigger:
          (stepData.trigger as any) ??
          (stepData.type === 'CHECK_IN' ? 'MANUAL_CUSTOMER' : 'MANUAL_STAFF'),
      },
    });

    // Create transitions if provided
    if (transitions?.length) {
      await this.prisma.flowStepTransition.createMany({
        data: transitions.map((t, i) => ({
          fromStepId: step.id,
          toStepId: t.toStepId,
          flowId,
          condition: t.condition ?? undefined,
          label: t.label,
          priority: t.priority ?? i,
          isDefault: t.isDefault ?? false,
        })),
      });
    }

    await this.ensureBookends(flowId);
    return this.prisma.flowStepTemplate.findUnique({
      where: { id: step.id },
      include: { transitions: true },
    });
  }

  async updateStep(tenantId: string, stepId: string, dto: UpdateStepDto) {
    const step = await this.prisma.flowStepTemplate.findUnique({
      where: { id: stepId },
      include: { flow: true },
    });
    if (!step || step.flow.tenantId !== tenantId)
      throw new NotFoundException('Step not found');

    const {
      transitions,
      stepOrder,
      flowId: _fid,
      serviceId: _sid,
      ...updateData
    } = dto as any;
    if (step.type === 'CHECK_OUT') {
      // Completed stage: only wording / customer-facing view / notification can change.
      const allowed = [
        'name',
        'description',
        'customerView',
        'customerInstruction',
        'notifyCustomerOnActivation',
        'notificationTemplate',
      ];
      for (const k of Object.keys(updateData)) {
        if (!allowed.includes(k)) delete updateData[k];
      }
    } else if (updateData.type === 'CHECK_OUT') {
      throw new BadRequestException(
        'Cannot convert a stage into a terminal completed stage.',
      );
    }

    const updated = await this.prisma.flowStepTemplate.update({
      where: { id: stepId },
      data: updateData,
    });

    // Replace transitions if provided
    if (transitions !== undefined) {
      await this.prisma.flowStepTransition.deleteMany({
        where: { fromStepId: stepId },
      });
      if (transitions.length) {
        await this.prisma.flowStepTransition.createMany({
          data: transitions.map((t: any, i: number) => ({
            fromStepId: stepId,
            toStepId: t.toStepId,
            flowId: step.flowId,
            condition: t.condition ?? undefined,
            label: t.label,
            priority: t.priority ?? i,
            isDefault: t.isDefault ?? false,
          })),
        });
      }
    }

    return this.prisma.flowStepTemplate.findUnique({
      where: { id: stepId },
      include: { transitions: true },
    });
  }

  async deleteStep(tenantId: string, stepId: string) {
    const step = await this.prisma.flowStepTemplate.findUnique({
      where: { id: stepId },
      include: { flow: true },
    });
    if (!step || step.flow.tenantId !== tenantId)
      throw new NotFoundException('Step not found');
    if (step.type === 'CHECK_OUT') {
      throw new BadRequestException(
        'Completed Stage (Check-out) is the required terminal stage and cannot be deleted.',
      );
    }
    await this.prisma.flowStepTemplate.delete({ where: { id: stepId } });
  }

  async reorderSteps(
    tenantId: string,
    flowId: string,
    orderedStepIds: string[],
  ) {
    const flow = await this.prisma.serviceFlow.findUnique({
      where: { id: flowId },
    });
    if (!flow || flow.tenantId !== tenantId)
      throw new NotFoundException('Flow not found');

    const all = await this.prisma.flowStepTemplate.findMany({
      where: { flowId },
    });
    const checkOutSteps = all.filter((s) => s.type === 'CHECK_OUT');
    const checkOutIds = new Set(checkOutSteps.map((s) => s.id));
    const reorderableIds = orderedStepIds.filter((id) => !checkOutIds.has(id));

    await this.prisma.$transaction(
      reorderableIds.map((stepId, index) =>
        this.prisma.flowStepTemplate.update({
          where: { id: stepId },
          data: { stepOrder: index },
        }),
      ),
    );
    await this.ensureBookends(flowId);

    return this.getFlowWithSteps(tenantId, flowId);
  }

  // ── Industry Templates ──────────────────────────────────────────────────────

  async listIndustryTemplates(tenantId?: string) {
    const templates = await this.prisma.blueprintFlow.findMany({
      where: tenantId
        ? {
            OR: [{ tenantId: null }, { tenantId: tenantId }],
          }
        : { tenantId: null },
      include: {
        _count: { select: { steps: true } },
        steps: { orderBy: { stepOrder: 'asc' } },
      },
    });

    return templates.map((t) => ({
      key: t.key,
      name: t.name,
      description: t.description,
      businessTypes: t.businessTypes,
      stepCount: t._count.steps,
      steps: t.steps,
    }));
  }

  async applyIndustryTemplate(
    tenantId: string,
    serviceId: string | undefined,
    templateKey: string,
    includedStepNames?: string[],
  ) {
    const template = await this.prisma.blueprintFlow.findUnique({
      where: { key: templateKey },
      include: { steps: { orderBy: { stepOrder: 'asc' } } },
    });

    if (!template)
      throw new BadRequestException(`Template "${templateKey}" not found`);
    if (template.tenantId && template.tenantId !== tenantId) {
      throw new BadRequestException(
        `Template "${templateKey}" not available for this tenant`,
      );
    }

    // Remove existing flow if any
    if (serviceId) {
      const existing = await this.prisma.serviceFlow.findUnique({
        where: { serviceId },
      });
      if (existing) {
        if (existing.tenantId !== tenantId)
          throw new NotFoundException('Service not found');
        await this.prisma.serviceFlow.delete({ where: { id: existing.id } });
      }
    }

    // Create flow
    const flow = await this.prisma.serviceFlow.create({
      data: {
        tenantId,
        serviceId: serviceId || null,
        name: template.name,
        description: template.description,
        isActive: true,
      },
    });

    // Filter and Create steps (middle stages start at 1; 0 is reserved for Check-in)
    const chosen = template.steps.filter(
      (s) => !includedStepNames || includedStepNames.includes(s.name),
    );
    const paymentIdx = chosen.findIndex((s) => s.type === 'PAYMENT');
    // Payment is only ever collected at check-in or check-out — derive it from the
    // template's old PAYMENT stage position (after real service work = checkout).
    const paymentTiming =
      paymentIdx === -1
        ? 'CHECKIN'
        : chosen
              .slice(0, paymentIdx)
              .some((s) => s.type === 'SERVICE' || s.type === 'COLLECTION')
          ? 'CHECKOUT'
          : 'CHECKIN';
    await this.prisma.serviceFlow.update({
      where: { id: flow.id },
      data: { paymentTiming },
    });

    const intermediateSteps = chosen.filter(
      (s) =>
        s.type !== 'PAYMENT' &&
        (s.type as string) !== 'CHECK_IN' &&
        (s.type as string) !== 'CHECK_OUT',
    );
    if (intermediateSteps.length > 0) {
      // Validate against plan intermediate stages limit
      await this.subscriptionService.checkLimit(
        tenantId,
        'stages',
        intermediateSteps.length - 1,
      );
    }

    let orderIndex = 1;
    let totalDuration = 0;
    for (const stepData of chosen) {
      if (
        stepData.type === 'PAYMENT' ||
        (stepData.type as string) === 'CHECK_IN' ||
        (stepData.type as string) === 'CHECK_OUT'
      ) {
        continue;
      }

      const { id, blueprintId, ...data } = stepData as any;
      await this.prisma.flowStepTemplate.create({
        data: {
          flowId: flow.id,
          ...data,
          stepOrder: orderIndex++, // Reassign order cleanly
        },
      });

      if (
        data.expectedDuration &&
        !data.isOptional &&
        !data.deferredByHours &&
        !data.deferredByDays
      ) {
        totalDuration += data.expectedDuration;
      }
    }

    // Update parent Service with the aggregated expectedDuration only if it doesn't have one
    if (totalDuration > 0 && serviceId) {
      const existingService = await this.prisma.service.findUnique({
        where: { id: serviceId },
        select: { expectedDuration: true },
      });
      if (!existingService?.expectedDuration) {
        await this.prisma.service.update({
          where: { id: serviceId },
          data: { expectedDuration: totalDuration },
        });
      }
    }

    await this.ensureBookends(flow.id);
    return this.getFlowWithSteps(tenantId, flow.id);
  }

  // ── Shared Utilities ────────────────────────────────────────────────────────

  async getFlowForVisitInstantiation(serviceId: string) {
    let flow = await this.prisma.serviceFlow.findUnique({
      where: { serviceId },
      include: {
        steps: {
          orderBy: { stepOrder: 'asc' },
        },
      },
    });

    if (flow) {
      const hasCheckOut = flow.steps.some((s) => s.type === 'CHECK_OUT');
      if (!hasCheckOut) {
        await this.ensureBookends(flow.id);
        flow = await this.prisma.serviceFlow.findUnique({
          where: { serviceId },
          include: {
            steps: {
              orderBy: { stepOrder: 'asc' },
            },
          },
        });
      }
    }

    return flow;
  }
}
