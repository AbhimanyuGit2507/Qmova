import { systemEmail } from '../../config/public-identity';
import {
  Injectable,
  NotFoundException,
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Logger,
} from '@nestjs/common';
import { setAtPath } from '@yq/shared';
import type { CopilotActionDraft, Prisma } from '@prisma/client';
import type { CreateAppointmentDto } from '../../appointment/dto/create-appointment.dto';
import type { UpdateAppointmentDto } from '../../appointment/dto/update-appointment.dto';
import { PrismaService } from '../../prisma/prisma.service';
import { DEFAULT_PAYMENT_TIMING } from '../../visit/payment-gate';
import {
  BOOKING_TOOLS,
  CopilotCaller,
  whyCopilotWriteRefused,
} from '../copilot-access';
import { AppointmentService } from '../../appointment/appointment.service';
import { customerBranchWhere } from '../../customer/customer.service';
import {
  allAtBranches,
  BRANCH_FIELDS,
  type BranchRecordKind,
} from '../../membership/branch-records';

export type DraftEntityType =
  | 'service'
  | 'location'
  | 'catalog'
  | 'journey'
  | 'whatsapp_template'
  | 'resource'
  | 'settings_batch'
  | 'appointment';

export interface CreateDraftParams {
  tenantId: string;
  userId: string;
  threadId: string;
  toolName: string;
  entityType?: DraftEntityType;
  entityId?: string;
  beforeSnapshot?: any;
  proposedPatch: any;
  diffSummary: any;
  impactAnalysis?: any;
}

const SERVICE_ALLOWLIST = [
  'name',
  'description',
  'basePrice',
  'priceCurrency',
  'paymentMode',
  'requiresPayment',
  'allowOfflinePayment',
  'expectedDuration',
  'bufferDuration',
  'concurrentSlots',
  'maxOverdueMinutes',
  'allowAppointments',
  'allowProviderSelection',
  'requireManualCheckIn',
  'appointmentGranularityMins',
  'useLocationHours',
  'slaPolicyId',
];

const LOCATION_ALLOWLIST = [
  'name',
  'address',
  'city',
  'timezone',
  'checkinRadiusMeters',
  'businessHours',
  'exceptionDates',
];

const DRAFT_TTL_MS = 24 * 60 * 60 * 1000;

export function isDraftUndoable(entityType?: string | null): boolean {
  return (
    entityType === 'service' ||
    entityType === 'location' ||
    entityType === 'whatsapp_template' ||
    entityType === 'settings_batch'
  );
}

@Injectable()
export class DraftsService {
  private readonly logger = new Logger(DraftsService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly appointments: AppointmentService,
  ) {}

  async createDraft(params: CreateDraftParams) {
    return this.prisma.copilotActionDraft.create({
      data: {
        tenantId: params.tenantId,
        threadId: params.threadId,
        createdBy: params.userId,
        toolName: params.toolName,
        entityType: params.entityType,
        entityId: params.entityId,
        beforeSnapshot: params.beforeSnapshot || null,
        proposedPatch: params.proposedPatch,
        diffSummary: params.diffSummary,
        impactAnalysis: params.impactAnalysis || null,
        status: 'PENDING',
      },
    });
  }

  /**
   * Checks a change against the person's own rights on the normal pages.
   * `change` is a tool's arguments, or the stored patch of a draft.
   */
  async whyRefused(
    tenantId: string,
    caller: CopilotCaller,
    toolName: string,
    change: Record<string, any>,
    entityId?: string | null,
  ): Promise<string | null> {
    const branches: Array<string | null> = [];
    const settings: string[] = [];
    if (toolName === 'stage_settings_patch') {
      for (const c of change.changes ?? change.items ?? []) {
        settings.push(String(c.key));
        branches.push(c.locationId ?? null);
      }
    } else if (toolName === 'stage_location_update') {
      branches.push(change.locationId ?? entityId ?? null);
    } else if (toolName === 'stage_resource_update') {
      if (change.action === 'create' || change.patch?.locationId) {
        branches.push(change.patch?.locationId ?? null);
      }
      if (change.resourceId) {
        const resource = await this.prisma.resource.findFirst({
          where: { id: change.resourceId, tenantId },
          select: { locationId: true },
        });
        branches.push(resource?.locationId ?? null);
      }
    } else if (BOOKING_TOOLS.has(toolName)) {
      if (!(await this.bookingInScope(tenantId, caller, change)))
        branches.push(null);
    } else if (toolName === 'stage_whatsapp_template_update') {
      branches.push(null);
    } else {
      const flow =
        !change.serviceId && change.flowId
          ? await this.prisma.serviceFlow.findFirst({
              where: { id: change.flowId, tenantId },
              select: { serviceId: true },
            })
          : null;
      const ids: string[] =
        change.serviceIds ??
        [change.serviceId ?? flow?.serviceId ?? entityId].filter(Boolean);
      const services = await this.prisma.service.findMany({
        where: { id: { in: ids }, tenantId },
        select: { locationId: true },
      });
      branches.push(...services.map((s) => s.locationId));
      if (services.length < ids.length || ids.length === 0) branches.push(null);
    }
    return whyCopilotWriteRefused(caller, toolName, {
      settings,
      branches,
      removes: change.action === 'delete',
    });
  }

  /** Everything a booking names, like the same request made by hand. */
  private async bookingInScope(
    tenantId: string,
    { scope }: CopilotCaller,
    booking: Record<string, any>,
  ): Promise<boolean> {
    if (scope.all) return true;
    const named = new Map<BranchRecordKind, Set<string>>();
    for (const part of [booking, booking.changes ?? {}])
      for (const [field, kind] of Object.entries(BRANCH_FIELDS))
        if (part[field])
          named.set(
            kind,
            new Set([...(named.get(kind) ?? []), String(part[field])]),
          );
    if (!(await allAtBranches(this.prisma, tenantId, scope.locationIds, named)))
      return false;
    if (!booking.customerId) return true;
    // Someone only seen elsewhere can't be booked from here either.
    const known = await this.prisma.customer.count({
      where: {
        id: booking.customerId,
        tenantId,
        ...customerBranchWhere(scope.locationIds),
      },
    });
    return known > 0;
  }

  private async assertMayChange(
    tenantId: string,
    caller: CopilotCaller,
    draft: {
      toolName: string;
      proposedPatch: unknown;
      entityId: string | null;
    },
  ) {
    const refused = await this.whyRefused(
      tenantId,
      caller,
      draft.toolName,
      (draft.proposedPatch ?? {}) as Record<string, any>,
      draft.entityId,
    );
    if (refused) {
      const reason = refused.replace('Permission denied: ', '');
      throw new ForbiddenException(reason[0].toUpperCase() + reason.slice(1));
    }
  }

  async getDraft(tenantId: string, draftId: string) {
    const draft = await this.prisma.copilotActionDraft.findFirst({
      where: { id: draftId, tenantId },
    });
    if (!draft) {
      throw new NotFoundException(`Draft ${draftId} not found`);
    }
    return draft;
  }

  /** The suggestions this person could confirm themselves. */
  async getPendingDrafts(
    tenantId: string,
    caller: CopilotCaller,
    threadId?: string,
  ) {
    const cutoff = new Date(Date.now() - DRAFT_TTL_MS);
    const waiting = await this.prisma.copilotActionDraft.findMany({
      where: {
        tenantId,
        ...(threadId ? { threadId } : {}),
        status: 'PENDING',
        createdAt: { gte: cutoff },
      },
      orderBy: { createdAt: 'desc' },
      take: 50,
    });
    const refused = await Promise.all(
      waiting.map((d) =>
        this.whyRefused(
          tenantId,
          caller,
          d.toolName,
          (d.proposedPatch ?? {}) as Record<string, any>,
          d.entityId,
        ),
      ),
    );
    return waiting.filter((_, i) => !refused[i]).slice(0, 10);
  }

  private async applySettingsItems(
    tx: any,
    tenantId: string,
    items: Array<{
      scope: 'tenant' | 'location' | 'emailSettings';
      storagePath: string;
      locationId?: string;
      value: unknown;
    }>,
  ) {
    const tenantPatch: Record<string, unknown> = {};
    const emailPatch: Record<string, unknown> = {};
    const locPatches = new Map<string, Record<string, unknown>>();

    for (const item of items) {
      if (item.scope === 'tenant') {
        tenantPatch[item.storagePath] = item.value;
      } else if (item.scope === 'emailSettings') {
        emailPatch[item.storagePath] = item.value;
      } else if (item.scope === 'location' && item.locationId) {
        if (!locPatches.has(item.locationId))
          locPatches.set(item.locationId, {});
        locPatches.get(item.locationId)![item.storagePath] = item.value;
      }
    }

    if (Object.keys(tenantPatch).length > 0) {
      const current = await tx.tenant.findUnique({ where: { id: tenantId } });
      if (current) {
        const data = buildNestedPrismaUpdate(current, tenantPatch);
        await tx.tenant.update({ where: { id: tenantId }, data });
      }
    }

    if (Object.keys(emailPatch).length > 0) {
      const current = await tx.tenantEmailSettings.findUnique({
        where: { tenantId },
      });
      if (current) {
        const data = buildNestedPrismaUpdate(current, emailPatch);
        await tx.tenantEmailSettings.update({ where: { tenantId }, data });
      } else {
        await tx.tenantEmailSettings.create({
          data: {
            tenantId,
            // Empty: the business name and its own email are used.
            displayName: (emailPatch.displayName as string) || '',
            replyToEmail: (emailPatch.replyToEmail as string) || '',
            isEmailPaused: Boolean(emailPatch.isEmailPaused),
            footerAddress: (emailPatch.footerAddress as string) || null,
          },
        });
      }
    }

    for (const [locId, patchMap] of locPatches.entries()) {
      const current = await tx.location.findFirst({
        where: { id: locId, tenantId },
      });
      if (!current) continue;
      const data = buildNestedPrismaUpdate(current, patchMap);
      await tx.location.update({
        where: { id: locId },
        data,
      });
    }
  }

  async confirmDraft(
    tenantId: string,
    userId: string,
    draftId: string,
    caller: CopilotCaller,
  ) {
    const draft = await this.getDraft(tenantId, draftId);

    if (draft.status !== 'PENDING') {
      throw new BadRequestException(
        `Draft is already ${draft.status.toLowerCase()}`,
      );
    }
    if (Date.now() - draft.createdAt.getTime() > DRAFT_TTL_MS) {
      throw new BadRequestException(
        'This suggestion is more than a day old. Ask the assistant again, so it starts from the current values.',
      );
    }
    await this.assertMayChange(tenantId, caller, draft);

    const { entityType, entityId, proposedPatch, toolName } = draft;
    if (BOOKING_TOOLS.has(toolName))
      return this.confirmBooking(tenantId, userId, draft);
    let invalidateQueryKeys: string[] = [];

    await this.prisma.$transaction(async (tx) => {
      // Claimed first: two clicks at once must not raise a price twice.
      const claimed = await tx.copilotActionDraft.updateMany({
        where: { id: draftId, tenantId, status: 'PENDING' },
        data: { status: 'APPLIED', appliedAt: new Date() },
      });
      if (claimed.count === 0) {
        throw new BadRequestException('This suggestion was already handled.');
      }

      if (
        entityType === 'settings_batch' ||
        toolName === 'stage_settings_patch'
      ) {
        const batch = proposedPatch as {
          items?: Array<{
            scope: 'tenant' | 'location' | 'emailSettings';
            storagePath: string;
            locationId?: string;
            after: unknown;
          }>;
          invalidateQueryKeys?: string[];
        };
        const items = (batch.items || []).map((i) => ({
          scope: i.scope,
          storagePath: i.storagePath,
          locationId: i.locationId,
          value: i.after,
        }));
        await this.applySettingsItems(tx, tenantId, items);
        invalidateQueryKeys = batch.invalidateQueryKeys || [
          'tenant',
          'locations',
        ];
      } else if (entityType === 'service' && entityId) {
        const servicePatch = pickDefined(
          proposedPatch as any,
          SERVICE_ALLOWLIST,
        );
        if (Object.keys(servicePatch).length > 0) {
          const { count } = await tx.service.updateMany({
            where: { id: entityId, tenantId },
            data: servicePatch,
          });
          if (count === 0) throw new NotFoundException('Service not found');
        }
        invalidateQueryKeys = ['services', 'service'];
      } else if (entityType === 'location' && entityId) {
        const locPatch = pickDefined(proposedPatch as any, LOCATION_ALLOWLIST);
        if (Object.keys(locPatch).length > 0) {
          const { count } = await tx.location.updateMany({
            where: { id: entityId, tenantId },
            data: locPatch,
          });
          if (count === 0) throw new NotFoundException('Location not found');
        }
        invalidateQueryKeys = ['locations', 'location'];
      } else if (toolName === 'stage_catalog_batch_mutation') {
        const { serviceId, operations } = proposedPatch as any;
        const ownsService = await tx.service.findFirst({
          where: { id: serviceId, tenantId },
          select: { id: true },
        });
        if (!ownsService) throw new NotFoundException('Service not found');

        let catalog = await tx.serviceCatalog.findFirst({
          where: { serviceId, tenantId },
        });
        if (!catalog) {
          catalog = await tx.serviceCatalog.create({
            data: {
              tenantId,
              serviceId,
              name: 'Default Catalog',
            },
          });
        }

        if (Array.isArray(operations)) {
          for (const op of operations) {
            if (op.action === 'add') {
              await tx.serviceCatalogItem.create({
                data: {
                  catalogId: catalog.id,
                  name: op.name,
                  category: op.category || 'General',
                  unitPrice: Math.round(Number(op.price || 0) * 100),
                  isAvailable: op.inStock !== false,
                  description: op.description || null,
                },
              });
            } else if (op.action === 'update' && op.itemId) {
              const itemPatch: any = {};
              if (op.name) itemPatch.name = op.name;
              if (op.category) itemPatch.category = op.category;
              if (op.price !== undefined)
                itemPatch.unitPrice = Math.round(Number(op.price) * 100);
              if (op.inStock !== undefined) itemPatch.isAvailable = op.inStock;
              if (op.description !== undefined)
                itemPatch.description = op.description;

              await tx.serviceCatalogItem.updateMany({
                where: { id: op.itemId, catalogId: catalog.id },
                data: itemPatch,
              });
            } else if (op.action === 'toggle_stock' && op.itemId) {
              await tx.serviceCatalogItem.updateMany({
                where: { id: op.itemId, catalogId: catalog.id },
                data: { isAvailable: Boolean(op.inStock) },
              });
            } else if (
              (op.action === 'price_adjust_pct' ||
                op.action === 'price_adjust_flat') &&
              op.itemId
            ) {
              const existing = await tx.serviceCatalogItem.findFirst({
                where: { id: op.itemId, catalogId: catalog.id },
              });
              if (existing) {
                const delta = Number(op.price || 0);
                const nextPrice =
                  op.action === 'price_adjust_pct'
                    ? Math.round(existing.unitPrice * (1 + delta / 100))
                    : Math.round(existing.unitPrice + delta * 100);
                await tx.serviceCatalogItem.update({
                  where: { id: existing.id },
                  data: { unitPrice: Math.max(0, nextPrice) },
                });
              }
            } else if (op.action === 'remove' && op.itemId) {
              await tx.serviceCatalogItem.deleteMany({
                where: { id: op.itemId, catalogId: catalog.id },
              });
            }
          }
        }
        invalidateQueryKeys = ['service-catalog', 'services', 'service'];
      } else if (toolName === 'stage_bulk_pricing_adjustment') {
        const { serviceIds, adjustmentType, value, applyTo } =
          proposedPatch as any;
        const targetServices = await tx.service.findMany({
          where: { id: { in: serviceIds }, tenantId },
        });

        for (const svc of targetServices) {
          if (
            (applyTo === 'base_price' || applyTo === 'both') &&
            svc.basePrice !== null
          ) {
            const newPrice = Math.max(
              0,
              adjustmentType === 'percent'
                ? Math.round(svc.basePrice * (1 + value / 100))
                : Math.round(svc.basePrice + value * 100),
            );
            await tx.service.update({
              where: { id: svc.id },
              data: { basePrice: newPrice },
            });
          }

          if (applyTo === 'catalog_items' || applyTo === 'both') {
            const catalog = await tx.serviceCatalog.findFirst({
              where: { serviceId: svc.id, tenantId },
              include: { items: true },
            });
            if (catalog && catalog.items.length > 0) {
              for (const item of catalog.items) {
                const newItemPrice = Math.max(
                  0,
                  adjustmentType === 'percent'
                    ? Math.round(item.unitPrice * (1 + value / 100))
                    : Math.round(item.unitPrice + value * 100),
                );
                await tx.serviceCatalogItem.update({
                  where: { id: item.id },
                  data: { unitPrice: newItemPrice },
                });
              }
            }
          }
        }
        invalidateQueryKeys = ['services', 'service', 'service-catalog'];
      } else if (toolName === 'stage_journey_flow_mutation') {
        const { serviceId, flowId, stages } = proposedPatch as any;
        let flow: any = null;
        if (flowId) {
          flow = await tx.serviceFlow.findFirst({
            where: { id: flowId, tenantId },
            include: { steps: { orderBy: { stepOrder: 'asc' } } },
          });
        }
        if (!flow && serviceId) {
          flow = await tx.serviceFlow.findFirst({
            where: { serviceId, tenantId },
            include: { steps: { orderBy: { stepOrder: 'asc' } } },
          });
        }
        if (!flow && serviceId) {
          const ownsService = await tx.service.findFirst({
            where: { id: serviceId, tenantId },
            select: { id: true, name: true },
          });
          if (!ownsService) throw new NotFoundException('Service not found');
          flow = await tx.serviceFlow.create({
            data: {
              tenantId,
              serviceId,
              name: `${ownsService.name} Flow`,
              paymentTiming: DEFAULT_PAYMENT_TIMING,
            },
            include: { steps: true },
          });
        }
        if (!flow) {
          throw new BadRequestException(
            'Could not resolve a target journey flow for this workspace.',
          );
        }

        // Non-destructive in-place update/insert (preserves historical VisitStep records!)
        if (Array.isArray(stages)) {
          const existingSteps: any[] = flow.steps || [];
          const matchedIds = new Set<string>();
          for (const [idx, s] of stages.entries()) {
            const match =
              existingSteps.find(
                (e) =>
                  !matchedIds.has(e.id) &&
                  e.name.trim().toLowerCase() ===
                    String(s.name || '')
                      .trim()
                      .toLowerCase(),
              ) ||
              existingSteps.find(
                (e) =>
                  !matchedIds.has(e.id) && e.stepOrder === (s.order || idx + 1),
              );

            if (match) {
              matchedIds.add(match.id);
              await tx.flowStepTemplate.update({
                where: { id: match.id },
                data: {
                  stepOrder: s.order || idx + 1,
                  name: s.name,
                  description: s.description ?? match.description,
                  type: s.type || match.type,
                  trigger: s.trigger || match.trigger,
                  requiresQrScan:
                    s.requiresQrScan !== undefined
                      ? Boolean(s.requiresQrScan)
                      : match.requiresQrScan,
                  requiresStaffAction:
                    s.requiresStaffAction !== undefined
                      ? Boolean(s.requiresStaffAction)
                      : match.requiresStaffAction,
                },
              });
            } else {
              await tx.flowStepTemplate.create({
                data: {
                  flowId: flow.id,
                  stepOrder: s.order || idx + 1,
                  name: s.name,
                  description: s.description || null,
                  type: s.type || 'SERVICE',
                  trigger: s.trigger || 'MANUAL_STAFF',
                  requiresQrScan: Boolean(s.requiresQrScan),
                  requiresStaffAction: s.requiresStaffAction !== false,
                },
              });
            }
          }
        }
        invalidateQueryKeys = [
          'service-flows',
          'service-flow',
          'services',
          'service',
        ];
      } else if (toolName === 'stage_whatsapp_template_update') {
        const { templateId, patch } = proposedPatch as any;
        const { count } = await tx.whatsAppTemplate.updateMany({
          where: { id: templateId, tenantId },
          data: pickDefined(patch, ['name', 'content', 'active']),
        });
        if (count === 0) throw new NotFoundException('Template not found');
        invalidateQueryKeys = ['communication'];
      } else if (toolName === 'stage_resource_update') {
        const { action, resourceId, patch } = proposedPatch as any;
        if (action === 'create') {
          await tx.resource.create({
            data: {
              tenantId,
              name: patch.name || 'Resource',
              type: patch.type || 'GENERAL',
              locationId:
                patch.locationId &&
                (await tx.location.findFirst({
                  where: { id: patch.locationId, tenantId },
                  select: { id: true },
                }))
                  ? patch.locationId
                  : null,
              status: patch.status || 'ACTIVE',
            },
          });
        } else if (action === 'update' && resourceId) {
          const changes = pickDefined(patch, [
            'name',
            'type',
            'status',
            'locationId',
          ]);
          if (
            changes.locationId &&
            !(await tx.location.findFirst({
              where: { id: changes.locationId as string, tenantId },
              select: { id: true },
            }))
          ) {
            throw new NotFoundException('Location not found');
          }
          await tx.resource.updateMany({
            where: { id: resourceId, tenantId },
            data: changes,
          });
        } else if (action === 'delete' && resourceId) {
          await tx.resource.deleteMany({
            where: { id: resourceId, tenantId },
          });
        }
        invalidateQueryKeys = ['resources'];
      }

      await tx.auditLog?.create?.({
        data: {
          tenantId,
          userId,
          action: 'COPILOT_DRAFT_APPLIED',
          resource: entityType || toolName,
          resourceId: entityId || draftId,
          details: {
            draftId,
            toolName,
            diffSummary: draft.diffSummary,
          },
        },
      });
    });

    this.logger.log(
      `Draft ${draftId} confirmed by user ${userId} for tenant ${tenantId}`,
    );

    return {
      success: true,
      draftId,
      status: 'APPLIED',
      canUndo: isDraftUndoable(entityType),
      invalidateQueryKeys,
      message: 'Changes confirmed and saved successfully.',
    };
  }

  /** Books, moves or cancels exactly as the Schedule page would. */
  private async confirmBooking(
    tenantId: string,
    userId: string,
    draft: CopilotActionDraft,
  ) {
    const { id: draftId, toolName } = draft;
    const claimed = await this.prisma.copilotActionDraft.updateMany({
      where: { id: draftId, tenantId, status: 'PENDING' },
      data: { status: 'APPLIED', appliedAt: new Date() },
    });
    if (claimed.count === 0)
      throw new BadRequestException('This suggestion was already handled.');

    let booking: { id: string };
    try {
      if (toolName === 'stage_booking') {
        booking = await this.appointments.create({
          ...(draft.proposedPatch as unknown as CreateAppointmentDto),
          tenantId,
          bookingSource: 'RECEPTION',
        });
      } else {
        const { appointmentId, seen, changes } =
          draft.proposedPatch as unknown as {
            appointmentId: string;
            seen: string;
            changes: UpdateAppointmentDto;
          };
        const now = await this.appointments.findOne(appointmentId, tenantId);
        if (now.updatedAt.toISOString() !== seen)
          throw new ConflictException(
            'This booking changed in the meantime. Ask the assistant again.',
          );
        booking = await this.appointments.update(
          appointmentId,
          tenantId,
          changes,
        );
      }
    } catch (err) {
      // Nothing was booked, so the suggestion can be tried again.
      await this.prisma.copilotActionDraft.updateMany({
        where: { id: draftId, tenantId },
        data: { status: 'PENDING', appliedAt: null },
      });
      throw err;
    }

    await this.prisma.auditLog.create({
      data: {
        tenantId,
        userId,
        action: 'COPILOT_DRAFT_APPLIED',
        resource: 'appointment',
        resourceId: booking.id,
        details: {
          draftId,
          toolName,
          diffSummary: draft.diffSummary as Prisma.InputJsonValue,
        },
      },
    });
    return {
      success: true,
      draftId,
      status: 'APPLIED',
      canUndo: false,
      invalidateQueryKeys: ['schedule-view', 'appointments', 'waitlist'],
      message: 'Done.',
    };
  }

  async undoDraft(
    tenantId: string,
    userId: string,
    draftId: string,
    caller: CopilotCaller,
  ) {
    const draft = await this.getDraft(tenantId, draftId);
    await this.assertMayChange(tenantId, caller, draft);

    if (draft.status !== 'APPLIED') {
      throw new BadRequestException('Only APPLIED drafts can be undone');
    }

    if (!draft.beforeSnapshot || !isDraftUndoable(draft.entityType)) {
      throw new BadRequestException(
        'This draft does not have a reversible snapshot.',
      );
    }

    const { entityType, entityId, beforeSnapshot } = draft;
    let invalidateQueryKeys: string[] = [];

    await this.prisma.$transaction(async (tx) => {
      if (entityType === 'settings_batch') {
        const snap = beforeSnapshot as {
          items?: Array<{
            scope: 'tenant' | 'location' | 'emailSettings';
            storagePath: string;
            locationId?: string;
            before: unknown;
          }>;
        };
        const items = (snap.items || []).map((i) => ({
          scope: i.scope,
          storagePath: i.storagePath,
          locationId: i.locationId,
          value: i.before,
        }));
        await this.applySettingsItems(tx, tenantId, items);
        invalidateQueryKeys = (draft.proposedPatch as any)
          ?.invalidateQueryKeys || ['tenant', 'locations'];
      } else if (entityType === 'service' && entityId) {
        const restore = pickDefined(beforeSnapshot as any, SERVICE_ALLOWLIST);
        await tx.service.updateMany({
          where: { id: entityId, tenantId },
          data: restore,
        });
        invalidateQueryKeys = ['services', 'service'];
      } else if (entityType === 'location' && entityId) {
        const restore = pickDefined(beforeSnapshot as any, LOCATION_ALLOWLIST);
        await tx.location.updateMany({
          where: { id: entityId, tenantId },
          data: restore,
        });
        invalidateQueryKeys = ['locations', 'location'];
      } else if (entityType === 'whatsapp_template' && entityId) {
        const restore = pickDefined(beforeSnapshot as any, [
          'name',
          'content',
          'active',
        ]);
        await tx.whatsAppTemplate.updateMany({
          where: { id: entityId, tenantId },
          data: restore,
        });
        invalidateQueryKeys = ['communication'];
      }

      await tx.copilotActionDraft.update({
        where: { id: draftId },
        data: { status: 'UNDONE', undoneAt: new Date() },
      });

      await tx.auditLog?.create?.({
        data: {
          tenantId,
          userId,
          action: 'COPILOT_DRAFT_UNDONE',
          resource: entityType || draft.toolName,
          resourceId: entityId || draftId,
          details: { draftId, toolName: draft.toolName },
        },
      });
    });

    this.logger.log(
      `Draft ${draftId} reverted by user ${userId} for tenant ${tenantId}`,
    );

    return {
      success: true,
      draftId,
      status: 'UNDONE',
      invalidateQueryKeys,
      message: 'Changes reverted to the previous state.',
    };
  }

  async rejectDraft(
    tenantId: string,
    userId: string,
    draftId: string,
    caller: CopilotCaller,
  ) {
    const draft = await this.getDraft(tenantId, draftId);
    if (draft.createdBy !== userId)
      await this.assertMayChange(tenantId, caller, draft);

    if (draft.status !== 'PENDING') {
      throw new BadRequestException(
        `Draft is already ${draft.status.toLowerCase()}`,
      );
    }

    await this.prisma.copilotActionDraft.update({
      where: { id: draftId },
      data: { status: 'REJECTED' },
    });

    return {
      success: true,
      draftId,
      status: 'REJECTED',
    };
  }
}

function pickDefined(
  source: Record<string, unknown> | null | undefined,
  keys: string[],
): Record<string, any> {
  const out: Record<string, any> = {};
  for (const k of keys) {
    if (source && source[k] !== undefined) out[k] = source[k];
  }
  return out;
}

/** Merge flat and dot-path JSON updates against the current Prisma row. */
function buildNestedPrismaUpdate(
  currentRow: Record<string, unknown>,
  patchMap: Record<string, unknown>,
): Record<string, unknown> {
  const data: Record<string, unknown> = {};
  const jsonRoots = new Map<string, Record<string, unknown>>();

  for (const [storagePath, value] of Object.entries(patchMap)) {
    const dot = storagePath.indexOf('.');
    if (dot === -1) {
      data[storagePath] = value;
      continue;
    }
    const rootKey = storagePath.slice(0, dot);
    const subPath = storagePath.slice(dot + 1);
    const base =
      jsonRoots.get(rootKey) ??
      (currentRow[rootKey] && typeof currentRow[rootKey] === 'object'
        ? { ...(currentRow[rootKey] as Record<string, unknown>) }
        : {});
    jsonRoots.set(rootKey, setAtPath(base, subPath, value));
  }

  for (const [k, obj] of jsonRoots.entries()) {
    data[k] = obj;
  }
  return data;
}
