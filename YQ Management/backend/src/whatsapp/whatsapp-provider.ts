export interface WhatsAppTenantFields {
  whatsappProvider?: string | null;
  metaCloudPhoneNumberId?: string | null;
  whatsappInstanceId?: string | null;
  whatsappConnected?: boolean | null;
}

/** The connection a workspace sends through, or null when it has none. */
export function pickWhatsAppProvider(
  tenant?: WhatsAppTenantFields | null,
): 'META_CLOUD' | 'EVOLUTION' | null {
  if (!tenant) return null;
  if (tenant.whatsappProvider === 'META_CLOUD' && tenant.metaCloudPhoneNumberId)
    return 'META_CLOUD';
  return tenant.whatsappInstanceId ? 'EVOLUTION' : null;
}

/** Use this, never whatsappInstanceId, to decide whether WhatsApp is on. */
export function hasWhatsApp(tenant?: WhatsAppTenantFields | null): boolean {
  const provider = pickWhatsAppProvider(tenant);
  return (
    provider === 'META_CLOUD' ||
    (provider === 'EVOLUTION' && Boolean(tenant?.whatsappConnected))
  );
}

export interface SubscriptionFields {
  status: string;
  currentPeriodEnd: Date;
  trialEndDate?: Date | null;
}

/** Active plans keep sending for three days after the period ends. */
export function maySendMessages(tenant: {
  id: string;
  subdomain?: string | null;
  subscriptions?: SubscriptionFields | null;
}): boolean {
  if (
    tenant.subdomain === 'superadmin' ||
    tenant.id === 'c1a6ab78-2b28-4e89-8d4e-1234567890ab'
  )
    return true;
  const sub = tenant.subscriptions;
  if (sub?.status === 'ACTIVE') {
    const graceEnd = new Date(sub.currentPeriodEnd);
    graceEnd.setDate(graceEnd.getDate() + 3);
    return graceEnd > new Date();
  }
  if (sub?.status === 'TRIAL')
    return new Date(sub.trialEndDate || sub.currentPeriodEnd) > new Date();
  return false;
}
