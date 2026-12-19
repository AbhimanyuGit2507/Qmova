import type { PrismaClient } from '@prisma/client';

export interface StageNotificationRule {
  trigger?: string;
  templateId?: string;
  templateKey?: string;
  delayMinutes?: number;
  message?: string;
}

export interface StageNotificationVars {
  name?: string | null;
  token?: string | null;
  stage?: string | null;
  service?: string | null;
  location?: string | null;
  elapsedMins?: number | null;
}

const DEFAULT_TRIGGER_MESSAGES: Record<string, string> = {
  ON_START: 'Update: You have started the {{stage}} stage.',
  ON_COMPLETE: 'Update: You have completed the {{stage}} stage.',
  DELAY:
    'Update: You have been at {{stage}} for {{elapsedMins}} minutes. Thank you for your patience.',
};

export function interpolateNotificationVars(
  template: string,
  vars: StageNotificationVars,
): string {
  const name = (vars.name || 'Customer').trim() || 'Customer';
  const token = (vars.token || '').trim();
  const stage = (vars.stage || 'your current stage').trim();
  const service = (vars.service || '').trim();
  const location = (vars.location || '').trim();
  const elapsed =
    typeof vars.elapsedMins === 'number' && Number.isFinite(vars.elapsedMins)
      ? String(Math.max(0, Math.round(vars.elapsedMins)))
      : '';

  return template
    .replace(/\{\{\s*(name|customerName)\s*\}\}/gi, name)
    .replace(/\{\{\s*(token|displayId|ticket)\s*\}\}/gi, token)
    .replace(/\{\{\s*(stage|stepName|step)\s*\}\}/gi, stage)
    .replace(/\{\{\s*(service|serviceName)\s*\}\}/gi, service)
    .replace(/\{\{\s*(location|locationName)\s*\}\}/gi, location)
    .replace(/\{\{\s*(elapsedMins|minutes|delayMinutes)\s*\}\}/gi, elapsed)
    .replace(/\s{2,}/g, ' ')
    .trim();
}

export async function resolveStageNotificationText(
  prisma: Pick<PrismaClient, 'whatsAppTemplate'>,
  tenantId: string,
  rule: StageNotificationRule,
  vars: StageNotificationVars,
): Promise<string> {
  const ref = (rule.templateId || rule.templateKey || '').trim();
  let rawTemplate = typeof rule.message === 'string' ? rule.message.trim() : '';

  if (!rawTemplate && ref) {
    const dbTemplate = await prisma.whatsAppTemplate
      .findFirst({
        where: {
          tenantId,
          isActive: true,
          OR: [{ id: ref }, { key: ref }],
        },
        select: { content: true },
      })
      .catch(() => null);

    if (dbTemplate?.content?.trim()) {
      rawTemplate = dbTemplate.content.trim();
    }
  }

  if (!rawTemplate) {
    rawTemplate =
      DEFAULT_TRIGGER_MESSAGES[rule.trigger || ''] ||
      'Update regarding your visit at {{stage}}.';
  }

  return interpolateNotificationVars(rawTemplate, vars);
}

export function delayNotificationMarker(
  rule: StageNotificationRule,
  index: number,
): string {
  const key =
    (rule.templateId || rule.templateKey || '').trim() ||
    (typeof rule.delayMinutes === 'number'
      ? `${rule.delayMinutes}m`
      : String(index));
  return `DELAY_NOTIFICATION:${key}`;
}
