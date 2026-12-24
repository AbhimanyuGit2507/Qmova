import { resolveTenantPortalBaseUrl } from '@yq/shared';

/** The business's own address, where its customers belong. */
export const portalUrl = (
  tenant: Parameters<typeof resolveTenantPortalBaseUrl>[0],
): string =>
  resolveTenantPortalBaseUrl(
    tenant,
    process.env.DOMAIN_BASE ||
      process.env.NEXT_PUBLIC_DOMAIN_BASE ||
      'qmova.yqbuddy.com',
  );

export const ticketUrl = (visit: {
  tenant?: Parameters<typeof resolveTenantPortalBaseUrl>[0];
  accessToken?: string | null;
}): string =>
  `${portalUrl(visit.tenant)}/customer/status/${encodeURIComponent(visit.accessToken ?? '')}`;
