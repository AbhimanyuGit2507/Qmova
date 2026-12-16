import {
  Injectable,
  NotFoundException,
  BadRequestException,
  Logger,
} from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import { DEFAULT_PAYMENT_TIMING } from '../../visit/payment-gate';

export interface CreateDraftParams {
  tenantId: string;
  userId: string;
  threadId: string;
  toolName: string;
  entityType?: 'service' | 'location' | 'catalog' | 'journey';
  entityId?: string;
  beforeSnapshot?: any;
  proposedPatch: any;
  diffSummary: any;
  impactAnalysis?: any;
}

@Injectable()
export class DraftsService {
  private readonly logger = new Logger(DraftsService.name);

  constructor(private readonly prisma: PrismaService) {}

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

  async getDraft(tenantId: string, draftId: string) {
    const draft = await this.prisma.copilotActionDraft.findFirst({
      where: { id: draftId, tenantId },
    });
    if (!draft) {
      throw new NotFoundException(`Draft ${draftId} not found`);
    }
    return draft;
  }

  async getPendingDrafts(tenantId: string, threadId?: string) {
    return this.prisma.copilotActionDraft.findMany({
      where: {
        tenantId,
        ...(threadId ? { threadId } : {}),
        status: 'PENDING',
      },
      orderBy: { createdAt: 'desc' },
      take: 10,
    });
  }

  async confirmDraft(tenantId: string, userId: string, draftId: string) {
    const draft = await this.getDraft(tenantId, draftId);

    if (draft.status !== 'PENDING') {
      throw new BadRequestException(
        `Draft is already ${draft.status.toLowerCase()}`,
      );
    }

    const { entityType, entityId, proposedPatch, toolName } = draft;

    // Apply mutation inside a safe transaction
    await this.prisma.$transaction(async (tx) => {
      if (entityType === 'service' && entityId) {
        // Exclude virtual/non-model fields from the patch
        const { catalogChanges, ...servicePatch } = proposedPatch as any;
        if (Object.keys(servicePatch).length > 0) {
          await tx.service.update({
            where: { id: entityId },
            data: servicePatch,
          });
        }
      } else if (entityType === 'location' && entityId) {
        await tx.location.update({
          where: { id: entityId },
          data: proposedPatch as any,
        });
      } else if (toolName === 'stage_catalog_batch_mutation') {
        const { serviceId, operations } = proposedPatch as any;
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

              await tx.serviceCatalogItem.update({
                where: { id: op.itemId },
                data: itemPatch,
              });
            } else if (op.action === 'toggle_stock' && op.itemId) {
              await tx.serviceCatalogItem.update({
                where: { id: op.itemId },
                data: { isAvailable: Boolean(op.inStock) },
              });
            } else if (op.action === 'remove' && op.itemId) {
              await tx.serviceCatalogItem.delete({
                where: { id: op.itemId },
              });
            }
          }
        }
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
            let newPrice = svc.basePrice;
            if (adjustmentType === 'percent') {
              newPrice = Math.round(svc.basePrice * (1 + value / 100));
            } else {
              newPrice = Math.round(svc.basePrice + value * 100);
            }
            newPrice = Math.max(0, newPrice);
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
                let newItemPrice = item.unitPrice;
                if (adjustmentType === 'percent') {
                  newItemPrice = Math.round(item.unitPrice * (1 + value / 100));
                } else {
                  newItemPrice = Math.round(item.unitPrice + value * 100);
                }
                newItemPrice = Math.max(0, newItemPrice);
                await tx.serviceCatalogItem.update({
                  where: { id: item.id },
                  data: { unitPrice: newItemPrice },
                });
              }
            }
          }
        }
      } else if (toolName === 'stage_journey_flow_mutation') {
        const { serviceId, flowId, stages } = proposedPatch as any;
        let flow: any = null;
        if (flowId) {
          flow = await tx.serviceFlow.findFirst({
            where: { id: flowId, tenantId },
            include: { steps: true },
          });
        }
        if (!flow && serviceId) {
          flow = await tx.serviceFlow.findFirst({
            where: { serviceId, tenantId },
            include: { steps: true },
          });
        }

        if (!flow && serviceId) {
          flow = await tx.serviceFlow.create({
            data: {
              tenantId,
              serviceId,
              name: 'Service Flow',
              paymentTiming: DEFAULT_PAYMENT_TIMING,
            },
            include: { steps: true },
          });
        }

        if (Array.isArray(stages)) {
          // Replace or upsert steps
          await tx.flowStepTemplate.deleteMany({
            where: { flowId: flow.id },
          });

          for (const [idx, s] of stages.entries()) {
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
      } else if (toolName === 'stage_whatsapp_template_update') {
        const { templateId, patch } = proposedPatch as any;
        // The proposal comes from model output: only this business's own
        // templates, and only the editable text fields.
        const { count } = await tx.whatsAppTemplate.updateMany({
          where: { id: templateId, tenantId },
          data: pickDefined(patch, ['name', 'content', 'isActive', 'active']),
        });
        if (count === 0) throw new NotFoundException('Template not found');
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
          await tx.resource.update({
            where: { id: resourceId, tenantId },
            data: changes,
          });
        } else if (action === 'delete' && resourceId) {
          await tx.resource.delete({
            where: { id: resourceId, tenantId },
          });
        }
      }

      // Mark draft as APPLIED
      await tx.copilotActionDraft.update({
        where: { id: draftId },
        data: {
          status: 'APPLIED',
          appliedAt: new Date(),
        },
      });
    });

    this.logger.log(
      `Draft ${draftId} confirmed and applied by user ${userId} for tenant ${tenantId}`,
    );

    return {
      success: true,
      draftId,
      status: 'APPLIED',
      message: 'Changes confirmed and saved to database successfully',
    };
  }

  async undoDraft(tenantId: string, userId: string, draftId: string) {
    const draft = await this.getDraft(tenantId, draftId);

    if (draft.status !== 'APPLIED') {
      throw new BadRequestException('Only APPLIED drafts can be undone');
    }

    if (!draft.beforeSnapshot) {
      throw new BadRequestException(
        'No before_snapshot available to revert this draft',
      );
    }

    const { entityType, entityId, beforeSnapshot } = draft;

    await this.prisma.$transaction(async (tx) => {
      if (entityType === 'service' && entityId) {
        await tx.service.update({
          where: { id: entityId },
          data: beforeSnapshot as any,
        });
      } else if (entityType === 'location' && entityId) {
        await tx.location.update({
          where: { id: entityId },
          data: beforeSnapshot as any,
        });
      }

      await tx.copilotActionDraft.update({
        where: { id: draftId },
        data: {
          status: 'UNDONE',
          undoneAt: new Date(),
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
      message: 'Draft changes reverted successfully to previous state',
    };
  }

  async rejectDraft(tenantId: string, draftId: string) {
    const draft = await this.getDraft(tenantId, draftId);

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

/** Copy only the listed keys that are present (drops ownership fields). */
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
