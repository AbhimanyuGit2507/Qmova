import { z } from 'zod';
import {
  COPILOT_SETTINGS_MAP,
  getAtPath,
  searchSettingsRegistry,
  validateSettingValue,
  type CopilotSettingSpec,
} from '@yq/shared';
import { PrismaService } from '../../prisma/prisma.service';
import { DraftsService } from '../drafts/drafts.service';

export const SearchSettingsKbSchema = z.object({
  query: z
    .string()
    .min(1)
    .describe('Natural language search for any Qmova setting or sub-setting'),
  scope: z.enum(['tenant', 'location', 'emailSettings']).optional(),
  limit: z.number().min(1).max(20).default(8),
});

export const GetSettingsValuesSchema = z.object({
  keys: z
    .array(z.string())
    .min(1)
    .max(20)
    .describe('Registry setting keys to inspect'),
  locationId: z
    .string()
    .optional()
    .describe('Required when inspecting branch-scoped settings'),
});

export const StageSettingsPatchSchema = z.object({
  changes: z
    .array(
      z.object({
        key: z
          .string()
          .describe('Exact setting key returned by search_settings_kb'),
        locationId: z
          .string()
          .optional()
          .describe('Target location ID for branch-scoped settings'),
        value: z.any().describe('New value matching the setting valueType'),
        reason: z.string().optional(),
      }),
    )
    .min(1)
    .max(20),
  changeSummary: z
    .string()
    .describe('Plain English summary of this multi-setting update'),
});

export interface SettingsBatchItem {
  key: string;
  scope: CopilotSettingSpec['scope'];
  storagePath: string;
  locationId?: string;
  title: string;
  before: unknown;
  after: unknown;
  uiHref: string;
  safetyTier: CopilotSettingSpec['safetyTier'];
}

export class SettingsTools {
  constructor(
    private readonly prisma: PrismaService,
    private readonly draftsService: DraftsService,
  ) {}

  async searchSettingsKb(
    userRole: string,
    args: z.infer<typeof SearchSettingsKbSchema>,
  ) {
    const matches = searchSettingsRegistry(args.query, {
      scope: args.scope,
      limit: args.limit ?? 8,
    });
    return {
      query: args.query,
      matchCount: matches.length,
      settings: matches.map((s) => ({
        key: s.key,
        title: s.title,
        group: s.group,
        scope: s.scope,
        description: s.description,
        valueType: s.valueType,
        enumValues: s.enumValues,
        min: s.min,
        max: s.max,
        safetyTier: s.safetyTier,
        allowedForCurrentUser:
          s.safetyTier !== 'UI_ONLY_SECRET' &&
          s.requiredRoles.includes(userRole as never),
        uiHref: s.uiHref,
        note: s.note,
      })),
    };
  }

  private async readScopeObject(
    tenantId: string,
    scope: CopilotSettingSpec['scope'],
    locationId?: string,
  ): Promise<Record<string, unknown> | null> {
    if (scope === 'tenant') {
      const t = await this.prisma.tenant.findUnique({
        where: { id: tenantId },
        select: {
          name: true,
          selfServeModeEnabled: true,
          showSupportInfo: true,
          supportEmail: true,
          supportPhone: true,
          appointmentApprovalMode: true,
          chatbotEnabled: true,
          chatbotConfig: true,
          customerExperience: true,
          communicationConfig: true,
          enableSmartReviews: true,
          reviewWaitThresholdMins: true,
          taxConfig: true,
          invoicePrefix: true,
        },
      });
      return t ?? null;
    }

    if (scope === 'emailSettings') {
      const e = await this.prisma.tenantEmailSettings.findUnique({
        where: { tenantId },
        select: {
          displayName: true,
          replyToEmail: true,
          isEmailPaused: true,
          footerAddress: true,
        },
      });
      return e ?? {};
    }

    if (!locationId) return null;
    const loc = await this.prisma.location.findFirst({
      where: { id: locationId, tenantId },
      select: {
        id: true,
        name: true,
        address: true,
        city: true,
        timezone: true,
        checkinRadiusMeters: true,
        communicationConfig: true,
        smartRules: true,
        googlePlaceId: true,
      },
    });
    return loc ?? null;
  }

  async getSettingsValues(
    tenantId: string,
    args: z.infer<typeof GetSettingsValuesSchema>,
  ) {
    let targetLocationId = args.locationId;
    if (!targetLocationId) {
      const firstLoc = await this.prisma.location.findFirst({
        where: { tenantId },
        select: { id: true, name: true },
        orderBy: { createdAt: 'asc' },
      });
      targetLocationId = firstLoc?.id;
    }

    const cache = new Map<string, Record<string, unknown> | null>();
    const load = async (scope: CopilotSettingSpec['scope'], locId?: string) => {
      const ck = `${scope}:${locId || ''}`;
      if (!cache.has(ck)) {
        cache.set(ck, await this.readScopeObject(tenantId, scope, locId));
      }
      return cache.get(ck) ?? null;
    };

    const values: Array<Record<string, unknown>> = [];
    for (const key of args.keys) {
      const spec = COPILOT_SETTINGS_MAP.get(key);
      if (!spec) {
        values.push({
          key,
          error: 'Unknown setting key. Call search_settings_kb first.',
        });
        continue;
      }
      if (spec.safetyTier === 'UI_ONLY_SECRET') {
        values.push({
          key,
          title: spec.title,
          safetyTier: spec.safetyTier,
          uiHref: spec.uiHref,
          note: 'Secret/credential field — never readable via Copilot.',
        });
        continue;
      }
      const obj = await load(
        spec.scope,
        spec.scope === 'location' ? targetLocationId : undefined,
      );
      values.push({
        key,
        title: spec.title,
        scope: spec.scope,
        locationId: spec.scope === 'location' ? targetLocationId : undefined,
        currentValue: obj
          ? (getAtPath(obj, spec.storagePath) ?? spec.startsAs)
          : null,
        valueType: spec.valueType,
        enumValues: spec.enumValues,
        uiHref: spec.uiHref,
      });
    }

    return { locationIdUsed: targetLocationId ?? null, values };
  }

  async stageSettingsPatch(
    tenantId: string,
    userId: string,
    userRole: string,
    threadId: string,
    args: z.infer<typeof StageSettingsPatchSchema>,
  ) {
    const firstLoc = await this.prisma.location.findFirst({
      where: { tenantId },
      select: { id: true, name: true },
      orderBy: { createdAt: 'asc' },
    });

    const items: SettingsBatchItem[] = [];
    const diffSummary: Array<{
      field: string;
      humanLabel: string;
      before: unknown;
      after: unknown;
      uiHref: string;
    }> = [];
    const invalidateSet = new Set<string>();
    const errors: string[] = [];

    for (const change of args.changes) {
      const spec = COPILOT_SETTINGS_MAP.get(change.key);
      if (!spec) {
        errors.push(
          `Unknown setting key "${change.key}". Use search_settings_kb to find valid keys.`,
        );
        continue;
      }
      if (spec.safetyTier === 'UI_ONLY_SECRET') {
        errors.push(
          `"${spec.title}" cannot be edited via chat — update it at ${spec.uiHref}.`,
        );
        continue;
      }
      if (!spec.requiredRoles.includes(userRole as never)) {
        errors.push(`Your role (${userRole}) cannot change "${spec.title}".`);
        continue;
      }
      const validated = validateSettingValue(spec, change.value);
      if (!validated.ok) {
        errors.push(validated.error);
        continue;
      }

      const locId =
        spec.scope === 'location'
          ? change.locationId || firstLoc?.id
          : undefined;
      if (spec.scope === 'location' && !locId) {
        errors.push(`No branch/location found for "${spec.title}".`);
        continue;
      }

      const obj = await this.readScopeObject(tenantId, spec.scope, locId);
      if (!obj && spec.scope === 'location') {
        errors.push(`Branch "${locId}" not found in this workspace.`);
        continue;
      }

      const before = obj
        ? (getAtPath(obj, spec.storagePath) ?? spec.startsAs)
        : undefined;
      items.push({
        key: spec.key,
        scope: spec.scope,
        storagePath: spec.storagePath,
        locationId: locId,
        title: spec.title,
        before: before ?? null,
        after: validated.value,
        uiHref: spec.uiHref,
        safetyTier: spec.safetyTier,
      });
      diffSummary.push({
        field: spec.key,
        humanLabel: spec.title,
        before:
          before === undefined || before === null || before === ''
            ? 'Not set'
            : before,
        after: validated.value,
        uiHref: spec.uiHref,
      });
      spec.invalidateQueryKeys.forEach((k) => invalidateSet.add(k));
    }

    if (items.length === 0) {
      return {
        error: errors.join(' ') || 'No valid setting changes to stage.',
      };
    }

    const hasHighRisk = items.some((i) => i.safetyTier === 'HIGH_RISK_CONFIRM');
    const draft = await this.draftsService.createDraft({
      tenantId,
      userId,
      threadId,
      toolName: 'stage_settings_patch',
      entityType: 'settings_batch',
      entityId: tenantId,
      beforeSnapshot: { items: items.map((i) => ({ ...i })) },
      proposedPatch: {
        items,
        invalidateQueryKeys: Array.from(invalidateSet),
        hasHighRisk,
      },
      diffSummary,
      impactAnalysis: {
        settingsCount: items.length,
        hasHighRisk,
        summary: hasHighRisk
          ? `${items.length} setting(s) staged (includes high-impact change — review carefully)`
          : `${items.length} setting(s) staged in one atomic batch with full undo`,
      },
    });

    return {
      draftId: draft.id,
      status: 'PENDING',
      canUndo: true,
      changeSummary: args.changeSummary,
      diffSummary,
      skippedErrors: errors.length > 0 ? errors : undefined,
      invalidateQueryKeys: Array.from(invalidateSet),
      message: `Staged ${items.length} setting change(s). Click Apply to save them together (full undo available).`,
    };
  }
}
