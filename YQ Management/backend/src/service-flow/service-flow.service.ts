import {
  Injectable,
  NotFoundException,
  ConflictException,
  BadRequestException,
  Logger,
} from '@nestjs/common';
import type { Prisma, ServiceFlow } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { SubscriptionService } from '../subscription/subscription.service';
import {
  simulateServiceFlow,
  type FlowSimulationInput,
} from './flow-simulator.helper';
import { CreateFlowDto } from './dto/create-flow.dto';
import { UpdateFlowDto } from './dto/update-flow.dto';
import { CreateStepDto } from './dto/create-step.dto';
import { UpdateStepDto } from './dto/update-step.dto';
import { SaveStepsDto } from './dto/save-steps.dto';
import { planStepSave } from './save-steps.plan';
import { getTemplate } from './industry-templates';
import {
  assertLocationAllowed,
  BranchScopedUser,
  getBranchScope,
} from '../membership/branch-scope.util';
import {
  DEFAULT_PAYMENT_TIMING,
  templatePaymentTiming,
} from '../visit/payment-gate';

@Injectable()
export class ServiceFlowService {
  private readonly logger = new Logger(ServiceFlowService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly subscriptionService: SubscriptionService,
  ) {}

  // ── Branch scope ────────────────────────────────────────────────────────────
  // A journey belongs to the branch of the service it is linked to. A caller
  // limited to some branches (a MANAGER with SELECTED branches, or a legacy
  // allowedLocationIds list) may only read or change journeys of those
  // branches. Unlinked drafts and services with no branch are tenant-wide
  // and stay visible. Unknown ids pass here so the handler returns its 404.

  async assertServiceInScope(
    user: BranchScopedUser | null | undefined,
    tenantId: string,
    serviceId?: string | null,
  ) {
    if (!serviceId || getBranchScope(user).all) return;
    const service = await this.prisma.service.findFirst({
      where: { id: serviceId, tenantId },
      select: { locationId: true },
    });
    assertLocationAllowed(user, service?.locationId);
  }

  async assertFlowInScope(
    user: BranchScopedUser | null | undefined,
    tenantId: string,
    flowId: string,
  ) {
    if (getBranchScope(user).all) return;
    const flow = await this.prisma.serviceFlow.findFirst({
      where: { id: flowId, tenantId },
      select: { service: { select: { locationId: true } } },
    });
    assertLocationAllowed(user, flow?.service?.locationId);
  }

  async assertStepInScope(
    user: BranchScopedUser | null | undefined,
    tenantId: string,
    stepId: string,
  ) {
    if (getBranchScope(user).all) return;
    const step = await this.prisma.flowStepTemplate.findFirst({
      where: { id: stepId, flow: { tenantId } },
      select: {
        flow: { select: { service: { select: { locationId: true } } } },
      },
    });
    assertLocationAllowed(user, step?.flow?.service?.locationId);
  }

  /**
   * Queues and catalogs named by stages must belong to this tenant and, for
   * a branch-limited caller, to one of the caller's branches.
   */
  async assertStageRefsInScope(
    user: BranchScopedUser | null | undefined,
    tenantId: string,
    stages: Array<{ queueId?: string | null; orderCatalogId?: string | null }>,
  ) {
    const unique = (ids: Array<string | null | undefined>) => [
      ...new Set(ids.filter((id): id is string => !!id)),
    ];
    const queueIds = unique(stages.map((s) => s.queueId));
    const catalogIds = unique(stages.map((s) => s.orderCatalogId));

    if (queueIds.length) {
      const queues = await this.prisma.queue.findMany({
        where: { id: { in: queueIds }, tenantId },
        select: { locationId: true },
      });
      if (queues.length !== queueIds.length)
        throw new BadRequestException(
          'A stage names a queue that does not exist.',
        );
      queues.forEach((q) => assertLocationAllowed(user, q.locationId));
    }
    if (catalogIds.length) {
      const catalogs = await this.prisma.serviceCatalog.findMany({
        where: { id: { in: catalogIds }, tenantId },
        select: { service: { select: { locationId: true } } },
      });
      if (catalogs.length !== catalogIds.length)
        throw new BadRequestException(
          'A stage names a catalog that does not exist.',
        );
      catalogs.forEach((c) =>
        assertLocationAllowed(user, c.service?.locationId),
      );
    }
  }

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
        paymentTiming: dto.paymentTiming ?? DEFAULT_PAYMENT_TIMING,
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
  async ensureBookends(
    flowId: string,
    db: Pick<PrismaService, 'flowStepTemplate'> = this.prisma,
  ) {
    const steps = await db.flowStepTemplate.findMany({
      where: { flowId },
      orderBy: { stepOrder: 'asc' },
    });
    const checkOut = steps.find((s) => s.type === 'CHECK_OUT');
    const middleMax = steps
      .filter((s) => s.type !== 'CHECK_OUT')
      .reduce((m, s) => Math.max(m, s.stepOrder), 0);

    if (!checkOut) {
      await db.flowStepTemplate.create({
        data: {
          flowId,
          stepOrder: middleMax + 1,
          name: 'Done',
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
      await db.flowStepTemplate.update({
        where: { id: checkOut.id },
        data: { stepOrder: middleMax + 1 },
      });
    }
  }

  async getAllFlows(tenantId: string, user?: BranchScopedUser | null) {
    const scope = getBranchScope(user ?? { role: 'OWNER' });
    return this.prisma.serviceFlow.findMany({
      where: scope.all
        ? { tenantId }
        : {
            tenantId,
            OR: [
              { serviceId: null },
              { service: { locationId: null } },
              { service: { locationId: { in: scope.locationIds } } },
            ],
          },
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
        const target = await this.prisma.service.findFirst({
          where: { id: serviceId, tenantId },
          select: { id: true },
        });
        if (!target) throw new NotFoundException('Service not found');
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

  /** Connections may only point at stages of the same flow. */
  private async assertTargetsInFlow(
    flowId: string,
    transitions?: { toStepId?: string | null }[],
  ) {
    const ids = [
      ...new Set((transitions ?? []).map((t) => t.toStepId).filter(Boolean)),
    ] as string[];
    if (!ids.length) return;
    const found = await this.prisma.flowStepTemplate.count({
      where: { id: { in: ids }, flowId },
    });
    if (found !== ids.length) {
      throw new BadRequestException(
        'A connection points to a stage outside this flow.',
      );
    }
  }

  async createStep(tenantId: string, flowId: string, dto: CreateStepDto) {
    const flow = await this.prisma.serviceFlow.findUnique({
      where: { id: flowId },
    });
    if (!flow || flow.tenantId !== tenantId)
      throw new NotFoundException('Flow not found');

    const { transitions, ...stepData } = dto;
    await this.assertTargetsInFlow(flowId, transitions);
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
    if (!step?.flow || step.flow.tenantId !== tenantId)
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
      const flowId = step.flow.id;
      await this.assertTargetsInFlow(flowId, transitions);
      await this.prisma.flowStepTransition.deleteMany({
        where: { fromStepId: stepId },
      });
      if (transitions.length) {
        await this.prisma.flowStepTransition.createMany({
          data: transitions.map((t: any, i: number) => ({
            fromStepId: stepId,
            toStepId: t.toStepId,
            flowId,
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

  /**
   * Takes stages out of their journey. Visits keep the stages they went
   * through or are in; the nightly cleanup drops the ones no visit uses.
   */
  private async retireSteps(db: Prisma.TransactionClient, ids: string[]) {
    await db.flowStepTemplate.updateMany({
      where: { id: { in: ids } },
      data: { flowId: null },
    });
    await db.flowStepTransition.deleteMany({
      where: { toStepId: { in: ids } },
    });
  }

  async deleteStep(tenantId: string, stepId: string) {
    const step = await this.prisma.flowStepTemplate.findUnique({
      where: { id: stepId },
      include: { flow: true },
    });
    if (!step?.flow || step.flow.tenantId !== tenantId)
      throw new NotFoundException('Step not found');
    if (step.type === 'CHECK_OUT') {
      throw new BadRequestException(
        'The last stage ends the visit, so it cannot be deleted.',
      );
    }
    await this.retireSteps(this.prisma, [stepId]);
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

  /**
   * PUT /service-flows/by-service/:serviceId/steps — saves the whole stage
   * list and its connections in one transaction: creates, updates, deletes
   * and reorders stages, and replaces every connection. New stages are
   * named by temporary refs; the response maps each ref to its saved id.
   */
  async saveStepsForService(
    tenantId: string,
    serviceId: string,
    dto: SaveStepsDto,
  ) {
    const service = await this.prisma.service.findFirst({
      where: { id: serviceId, tenantId },
      select: { id: true, name: true },
    });
    if (!service) throw new NotFoundException('Service not found');

    // Stages may only point at this tenant's lines and catalogs.
    const queueIds = [
      ...new Set(dto.steps.map((s) => s.queueId).filter(Boolean)),
    ] as string[];
    if (queueIds.length) {
      const owned = await this.prisma.queue.count({
        where: { id: { in: queueIds }, tenantId },
      });
      if (owned !== queueIds.length)
        throw new BadRequestException(
          'A stage uses a line from another workspace.',
        );
    }
    const catalogIds = [
      ...new Set(dto.steps.map((s) => s.orderCatalogId).filter(Boolean)),
    ] as string[];
    if (catalogIds.length) {
      const owned = await this.prisma.serviceCatalog.count({
        where: { id: { in: catalogIds }, tenantId },
      });
      if (owned !== catalogIds.length)
        throw new BadRequestException(
          'A stage uses a catalog from another workspace.',
        );
    }

    const flow = await this.prisma.serviceFlow.findUnique({
      where: { serviceId },
      include: { steps: { select: { id: true, type: true } } },
    });
    if (flow && flow.tenantId !== tenantId)
      throw new NotFoundException('Service not found');
    if (
      flow &&
      dto.expectedUpdatedAt &&
      flow.updatedAt.getTime() !== new Date(dto.expectedUpdatedAt).getTime()
    ) {
      throw new ConflictException(
        'This visit flow changed since you opened it. Reload to see the latest version.',
      );
    }

    const plan = planStepSave(flow?.steps ?? [], dto);
    if (plan.intermediateAfter > plan.intermediateBefore) {
      await this.subscriptionService.checkLimit(
        tenantId,
        'stages',
        plan.intermediateAfter - 1,
      );
    }

    const idMap: Record<string, string> = {};
    await this.prisma.$transaction(
      async (tx) => {
        const flowId =
          flow?.id ??
          (
            await tx.serviceFlow.create({
              data: {
                tenantId,
                serviceId,
                name: service.name,
                isActive: true,
                paymentTiming: DEFAULT_PAYMENT_TIMING,
              },
            })
          ).id;

        if (plan.deleteIds.length) {
          await this.retireSteps(tx, plan.deleteIds);
        }
        await tx.flowStepTransition.deleteMany({ where: { flowId } });

        for (const step of plan.steps) {
          const data = step.data as any;
          if (step.id) {
            await tx.flowStepTemplate.update({
              where: { id: step.id },
              data: step.isCheckOut
                ? data
                : { ...data, stepOrder: step.stepOrder },
            });
            idMap[step.ref] = step.id;
          } else {
            const created = await tx.flowStepTemplate.create({
              data: {
                ...data,
                flowId,
                stepOrder: step.stepOrder,
                type: data.type ?? 'SERVICE',
                trigger:
                  data.trigger ??
                  (data.type === 'CHECK_IN'
                    ? 'MANUAL_CUSTOMER'
                    : 'MANUAL_STAFF'),
              },
            });
            idMap[step.ref] = created.id;
          }
        }
        await this.ensureBookends(flowId, tx);

        // The Completed stage may be referenced by its id without being listed.
        const resolve = (ref: string) => idMap[ref] ?? ref;
        if (plan.transitions.length) {
          await tx.flowStepTransition.createMany({
            data: plan.transitions.map((t) => ({
              flowId,
              fromStepId: resolve(t.from),
              toStepId: t.to ? resolve(t.to) : null,
              condition: (t.condition ?? undefined) as any,
              label: t.label,
              priority: t.priority,
              isDefault: t.isDefault,
            })),
          });
        }
        // Bump updatedAt so the next save's expectedUpdatedAt check works.
        await tx.serviceFlow.update({
          where: { id: flowId },
          data: { updatedAt: new Date() },
        });
      },
      { timeout: 20000 },
    );

    return {
      idMap,
      flow: await this.getFlowByServiceId(tenantId, serviceId),
    };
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

    let existing: ServiceFlow | null = null;
    if (serviceId) {
      const owned = await this.prisma.service.findFirst({
        where: { id: serviceId, tenantId },
        select: { id: true },
      });
      if (!owned) throw new NotFoundException('Service not found');
      existing = await this.prisma.serviceFlow.findUnique({
        where: { serviceId },
      });
      if (existing && existing.tenantId !== tenantId)
        throw new NotFoundException('Service not found');
    }

    // A template replaces the stages only: how the service is paid for and
    // whether its journey is paused stay as the owner set them.
    if (existing) {
      const old = await this.prisma.flowStepTemplate.findMany({
        where: { flowId: existing.id },
        select: { id: true },
      });
      await this.retireSteps(
        this.prisma,
        old.map((s) => s.id),
      );
    }
    const flow =
      existing ??
      (await this.prisma.serviceFlow.create({
        data: {
          tenantId,
          serviceId: serviceId || null,
          name: template.name,
          description: template.description,
        },
      }));

    // Filter and Create steps (middle stages start at 1; 0 is reserved for Check-in)
    const chosen = template.steps.filter(
      (s) => !includedStepNames || includedStepNames.includes(s.name),
    );
    const paymentTiming = templatePaymentTiming(chosen);
    if (!existing) {
      await this.prisma.serviceFlow.update({
        where: { id: flow.id },
        data: { paymentTiming },
      });
    }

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
    const stageIds = new Map<string, string>();
    for (const stepData of chosen) {
      if (
        stepData.type === 'PAYMENT' ||
        (stepData.type as string) === 'CHECK_IN' ||
        (stepData.type as string) === 'CHECK_OUT'
      ) {
        continue;
      }

      const { id, blueprintId, ...data } = stepData as any;
      const created = await this.prisma.flowStepTemplate.create({
        data: {
          flowId: flow.id,
          ...data,
          stepOrder: orderIndex++, // Reassign order cleanly
        },
      });
      stageIds.set(created.name, created.id);

      if (
        data.expectedDuration &&
        !data.isOptional &&
        !data.deferredByHours &&
        !data.deferredByDays
      ) {
        totalDuration += data.expectedDuration;
      }
    }

    // Results that lead somewhere else, when both stages were kept.
    const rules = (getTemplate(templateKey)?.steps ?? []).flatMap((stage) =>
      Object.entries(stage.goTo ?? {}).flatMap(([outcome, target]) => {
        const fromStepId = stageIds.get(stage.name);
        const toStepId = stageIds.get(target);
        return fromStepId && toStepId
          ? [
              {
                flowId: flow.id,
                fromStepId,
                toStepId,
                condition: { outcome },
                label: outcome,
              },
            ]
          : [];
      }),
    );
    if (rules.length > 0) {
      await this.prisma.flowStepTransition.createMany({ data: rules });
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

  async simulateFlow(
    tenantId: string,
    flowId: string,
    input: FlowSimulationInput = {},
  ) {
    const flow = await this.getFlowWithSteps(tenantId, flowId);
    if (!flow) throw new NotFoundException('Service flow not found');
    return simulateServiceFlow(flow.id, flow.steps, input);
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
