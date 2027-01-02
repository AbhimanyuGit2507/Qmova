import { BadRequestException, Injectable, Logger } from '@nestjs/common';
import { Cron } from '@nestjs/schedule';
import { aFewAtOnce } from '../common/a-few-at-once';
import { SingleInstance } from '../common/cron/single-instance.decorator';
import { decryptFields } from '../crypto/field-crypto';
import { PrismaService } from '../prisma/prisma.service';
import { withRlsBypass } from '../prisma/with-tenant';
import { explainMetaError, metaRequest, type MetaResponse } from './meta-graph';
import {
  META_TEMPLATE_CATALOGUE,
  META_TEMPLATE_LANGUAGE,
  buildCreatePayload,
  buildSendComponents,
  templatesForEvent,
  type CatalogueTemplate,
  type TemplateParams,
} from './meta-template-catalogue';

interface RemoteTemplate {
  id: string;
  name: string;
  language: string;
  category: string;
  status: string;
  rejected_reason?: string;
}

interface RemotePage {
  data?: RemoteTemplate[];
  paging?: { next?: string };
}

const CATALOGUE_NAMES = META_TEMPLATE_CATALOGUE.map((t) => t.name);

/** Event names Meta sends, mapped to the status we store. */
const EVENT_STATUS: Record<string, string> = {
  APPROVED: 'APPROVED',
  REINSTATED: 'APPROVED',
  PENDING: 'PENDING',
  IN_APPEAL: 'PENDING',
  REJECTED: 'REJECTED',
  PAUSED: 'PAUSED',
  DISABLED: 'DISABLED',
  LOCKED: 'DISABLED',
  ARCHIVED: 'DISABLED',
  DELETED: 'DISABLED',
  PENDING_DELETION: 'DISABLED',
};

/** Creates the built-in templates on a tenant's account and tracks approval. */
@Injectable()
export class MetaTemplateService {
  private readonly logger = new Logger(MetaTemplateService.name);

  constructor(private readonly prisma: PrismaService) {}

  private async credentials(tenantId: string) {
    const tenant = decryptFields(
      'Tenant',
      await this.prisma.tenant.findUnique({
        where: { id: tenantId },
        select: { metaCloudAccountId: true, metaCloudToken: true },
      }),
    );
    if (!tenant?.metaCloudAccountId || !tenant.metaCloudToken) return null;
    return { wabaId: tenant.metaCloudAccountId, token: tenant.metaCloudToken };
  }

  /** What the settings screen shows: every built-in message and its approval. */
  async list(tenantId: string) {
    const creds = await this.credentials(tenantId);
    const rows = creds
      ? await this.prisma.metaMessageTemplate.findMany({
          where: { tenantId, wabaId: creds.wabaId },
        })
      : [];
    const templates = META_TEMPLATE_CATALOGUE.map((t) => {
      const row = rows.find((r) => r.name === t.name);
      return {
        name: t.name,
        category: row?.category || t.category,
        body:
          t.body ||
          'Your verification code (WhatsApp supplies the wording for this one).',
        status: row?.status || 'NOT_SUBMITTED',
        reason: row?.rejectedReason || null,
        lastSyncedAt: row?.lastSyncedAt || null,
      };
    });
    return {
      connected: Boolean(creds),
      approved: templates.filter((t) => t.status === 'APPROVED').length,
      total: templates.length,
      templates,
    };
  }

  /** Reads approval status from Meta and submits whatever is missing. */
  async sync(tenantId: string, options: { submitMissing?: boolean } = {}) {
    const creds = await this.credentials(tenantId);
    if (!creds) {
      throw new BadRequestException(
        'Connect your official WhatsApp Business account first.',
      );
    }
    const remote = await this.fetchRemote(creds.wabaId, creds.token);

    const missing: CatalogueTemplate[] = [];
    for (const template of META_TEMPLATE_CATALOGUE) {
      const found = remote.find(
        (r) =>
          r.name === template.name &&
          r.language.split('_')[0] === META_TEMPLATE_LANGUAGE,
      );
      if (!found) {
        missing.push(template);
        continue;
      }
      await this.save(tenantId, creds.wabaId, template, {
        status: EVENT_STATUS[found.status] || found.status,
        category: found.category,
        metaTemplateId: found.id,
        rejectedReason:
          found.rejected_reason && found.rejected_reason !== 'NONE'
            ? found.rejected_reason
            : null,
      });
    }

    if (options.submitMissing !== false) {
      // Four at a time: quick enough for the settings screen, gentle on Meta.
      for (let i = 0; i < missing.length; i += 4) {
        await Promise.all(
          missing
            .slice(i, i + 4)
            .map((t) => this.submit(tenantId, creds.wabaId, creds.token, t)),
        );
      }
    }
    return this.list(tenantId);
  }

  private async fetchRemote(
    wabaId: string,
    token: string,
  ): Promise<RemoteTemplate[]> {
    const all: RemoteTemplate[] = [];
    let next: string | undefined =
      `${wabaId}/message_templates?fields=id,name,language,category,status,rejected_reason&limit=100`;
    for (let page = 0; next && page < 20; page++) {
      const res: MetaResponse<RemotePage> = await metaRequest(next, token);
      if (!res.ok) {
        throw new BadRequestException(explainMetaError(res.data.error));
      }
      all.push(...(res.data.data || []));
      const url: string | undefined = res.data.paging?.next;
      // The token travels with this request, so only ever follow Meta's own host.
      next = url?.startsWith('https://graph.facebook.com/') ? url : undefined;
    }
    return all;
  }

  private async submit(
    tenantId: string,
    wabaId: string,
    token: string,
    template: CatalogueTemplate,
  ) {
    try {
      const res = await metaRequest<{
        id?: string;
        status?: string;
        category?: string;
      }>(`${wabaId}/message_templates`, token, {
        method: 'POST',
        json: buildCreatePayload(template),
      });
      if (!res.ok) {
        const error = res.data.error;
        this.logger.warn(
          `Template ${template.name} was not accepted for tenant ${tenantId}: ${error?.code} ${error?.message}`,
        );
        await this.save(tenantId, wabaId, template, {
          status: 'ERROR',
          rejectedReason: error?.error_user_msg || explainMetaError(error),
        });
        return;
      }
      await this.save(tenantId, wabaId, template, {
        status: EVENT_STATUS[res.data.status || ''] || 'PENDING',
        category: res.data.category,
        metaTemplateId: res.data.id,
        rejectedReason: null,
        submittedAt: new Date(),
      });
    } catch (err) {
      this.logger.warn(
        `Template ${template.name} could not be submitted: ${err instanceof Error ? err.message : err}`,
      );
      await this.save(tenantId, wabaId, template, {
        status: 'ERROR',
        rejectedReason: 'WhatsApp could not be reached. Try again.',
      });
    }
  }

  private async save(
    tenantId: string,
    wabaId: string,
    template: CatalogueTemplate,
    data: {
      status: string;
      category?: string;
      metaTemplateId?: string;
      rejectedReason?: string | null;
      submittedAt?: Date;
    },
  ) {
    const values = { ...data, lastSyncedAt: new Date() };
    const key = {
      tenantId,
      wabaId,
      name: template.name,
      language: META_TEMPLATE_LANGUAGE,
    };
    await this.prisma.metaMessageTemplate.upsert({
      where: { tenantId_wabaId_name_language: key },
      create: {
        ...key,
        ...values,
        category: data.category || template.category,
      },
      update: values,
    });
  }

  /** First template for the event that is approved and has every detail. */
  async pick(
    tenantId: string,
    wabaId: string | null | undefined,
    eventType: string | undefined,
    params: TemplateParams,
    candidates = templatesForEvent(eventType),
  ): Promise<{ template: CatalogueTemplate; components: object[] } | null> {
    if (!wabaId) return null;
    const ready = candidates.flatMap((template) => {
      const components = buildSendComponents(template, params);
      return components ? [{ template, components }] : [];
    });
    if (!ready.length) return null;
    const approved = await this.prisma.metaMessageTemplate.findMany({
      where: {
        tenantId,
        wabaId,
        status: 'APPROVED',
        name: { in: ready.map((r) => r.template.name) },
      },
      select: { name: true },
    });
    const names = new Set(approved.map((a) => a.name));
    return ready.find((r) => names.has(r.template.name)) || null;
  }

  /** Meta refused a template we believed was approved: stop using it. */
  async markUnusable(tenantId: string, name: string, code?: number) {
    const status =
      code === 132015 ? 'PAUSED' : code === 132016 ? 'DISABLED' : 'PENDING';
    await this.prisma.metaMessageTemplate.updateMany({
      where: { tenantId, name },
      data: { status },
    });
  }

  /** Webhook: message_template_status_update and template_category_update. */
  async applyWebhook(
    wabaId: string,
    value: {
      event?: string;
      message_template_name?: string;
      reason?: string;
      new_category?: string;
    },
  ) {
    const name = value.message_template_name;
    if (!wabaId || !name || !CATALOGUE_NAMES.includes(name)) return;
    const status = value.event ? EVENT_STATUS[value.event] : undefined;
    if (!status && !value.new_category) return;
    await this.prisma.metaMessageTemplate.updateMany({
      where: { wabaId, name },
      data: {
        ...(status
          ? {
              status,
              rejectedReason:
                value.reason && value.reason !== 'NONE' ? value.reason : null,
            }
          : {}),
        ...(value.new_category ? { category: value.new_category } : {}),
        lastSyncedAt: new Date(),
      },
    });
  }

  /** Safety net for approval webhooks that never arrived. */
  @Cron('0 23 * * * *')
  @SingleInstance('MetaTemplateService.refreshPending', 3300)
  async refreshPending() {
    const tenants = await withRlsBypass(this.prisma, (tx) =>
      tx.metaMessageTemplate.findMany({
        where: { status: { in: ['PENDING', 'PAUSED'] } },
        distinct: ['tenantId'],
        select: { tenantId: true },
        take: 200,
      }),
    );
    await aFewAtOnce(
      tenants,
      5,
      ({ tenantId }) => this.sync(tenantId, { submitMissing: false }),
      ({ tenantId }, err) =>
        this.logger.warn(
          `Template refresh failed for tenant ${tenantId}: ${err.message}`,
        ),
    );
  }
}
