import { getContrastForeground } from '@yq/shared';
import { PrismaService } from '../prisma/prisma.service';

export const DEFAULT_COLOR = '#1571FF';

export interface TenantLook {
  /** Who customers see as the sender. */
  name: string;
  color: string;
  /** Black or white, whichever can be read on the colour. */
  onColor: string;
  /** null: show the business name instead. */
  logoUrl: string | null;
  /** Where replies go; null when the business gave no address. */
  replyTo: string | null;
}

/** The colour itself when it can be read on white, near-black otherwise. */
export const readableOnWhite = (color: string): string =>
  getContrastForeground(color) === '#FFFFFF' ? color : '#1e293b';

/**
 * How a business looks in emails to its customers. What it chose for emails
 * wins; otherwise its emails follow its customer pages.
 */
export function tenantLook(
  settings: {
    displayName?: string | null;
    brandColor?: string | null;
    logoUrl?: string | null;
    replyToEmail?: string | null;
  } | null,
  tenant: {
    name?: string | null;
    branding?: unknown;
    supportEmail?: string | null;
  } | null,
): TenantLook {
  const saved = (tenant?.branding ?? {}) as Record<string, unknown>;
  const branding = (saved.enabled === false ? {} : saved) as Record<
    string,
    string
  >;
  const color =
    [settings?.brandColor, branding.primaryColor].find((c) =>
      /^#[0-9a-f]{6}$/i.test(c ?? ''),
    ) ?? DEFAULT_COLOR;
  // Older rows were filled with our own address: that is not the business's.
  const ours = [
    process.env.SES_DEFAULT_FROM_EMAIL,
    process.env.BREVO_SENDER_EMAIL,
  ];
  const ownReply = settings?.replyToEmail?.trim();
  return {
    name: settings?.displayName?.trim() || tenant?.name || 'Qmova',
    color,
    onColor: getContrastForeground(color),
    logoUrl: settings?.logoUrl || branding.logoUrl || null,
    replyTo:
      (ownReply && !ours.includes(ownReply) ? ownReply : '') ||
      tenant?.supportEmail?.trim() ||
      null,
  };
}

export async function loadTenantLook(
  prisma: PrismaService,
  tenantId: string,
): Promise<TenantLook> {
  const [settings, tenant] = await Promise.all([
    prisma.tenantEmailSettings.findUnique({ where: { tenantId } }),
    prisma.tenant.findUnique({
      where: { id: tenantId },
      select: { name: true, branding: true, supportEmail: true },
    }),
  ]);
  return tenantLook(settings, tenant);
}
