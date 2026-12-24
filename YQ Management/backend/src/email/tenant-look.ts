import { getContrastForeground } from '@yq/shared';
import { PrismaService } from '../prisma/prisma.service';
import type { TenantBrandConfig } from './templates/template-types';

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
  /** Shown at the bottom of every email. */
  address: string | null;
  /** True when the plan or an own web address hides the Qmova name. */
  whiteLabel: boolean;
}

/** What `tenantLook` needs to know about a business. */
export const LOOK_FIELDS = {
  name: true,
  branding: true,
  supportEmail: true,
  customPortalDomainStatus: true,
  subscriptions: {
    select: { metadata: true, plan: { select: { features: true } } },
  },
} as const;

/** The colour itself when it can be read on white, near-black otherwise. */
export const readableOnWhite = (color: string): string =>
  getContrastForeground(color) === '#FFFFFF' ? color : '#1e293b';

type Features = { whiteLabeling?: boolean };
type Meta = { customFeatures?: Features };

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
    footerAddress?: string | null;
  } | null,
  tenant: {
    name?: string | null;
    branding?: unknown;
    supportEmail?: string | null;
    customPortalDomainStatus?: string | null;
    subscriptions?: {
      metadata?: unknown;
      plan?: { features?: unknown } | null;
    } | null;
  } | null,
): TenantLook {
  const plan = (tenant?.subscriptions?.plan?.features ?? {}) as Features;
  const extra = ((tenant?.subscriptions?.metadata ?? {}) as Meta)
    .customFeatures;
  const saved = (tenant?.branding ?? {}) as Record<string, string> & {
    enabled?: boolean;
  };
  const branding: Record<string, string> = saved.enabled === false ? {} : saved;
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
    address: settings?.footerAddress?.trim() || saved.address?.trim() || null,
    whiteLabel:
      { ...plan, ...extra }.whiteLabeling === true ||
      tenant?.customPortalDomainStatus === 'VERIFIED',
  };
}

/** The look as the email design takes it. */
export const brandOf = (look: TenantLook): TenantBrandConfig => ({
  displayName: look.name,
  brandColor: look.color,
  logoUrl: look.logoUrl ?? undefined,
  replyToEmail: look.replyTo ?? undefined,
  footerAddress: look.address ?? undefined,
  whiteLabel: look.whiteLabel,
});

export async function loadTenantLook(
  prisma: PrismaService,
  tenantId: string,
): Promise<TenantLook> {
  const [settings, tenant] = await Promise.all([
    prisma.tenantEmailSettings.findUnique({ where: { tenantId } }),
    prisma.tenant.findUnique({
      where: { id: tenantId },
      select: LOOK_FIELDS,
    }),
  ]);
  return tenantLook(settings, tenant);
}
