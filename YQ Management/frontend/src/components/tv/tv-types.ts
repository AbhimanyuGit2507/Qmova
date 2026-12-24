import type { PlanFeatures, TenantBranding } from '@yq/shared';

export type TvPrivacyMode = 'FULL_NAME' | 'MASKED_NAME' | 'TICKET_ONLY';

export interface CalledToken {
  id: string;
  displayId?: string;
  customerName?: string;
  queueName?: string;
  resourceName?: string;
  serviceName?: string;
  locationName?: string;
  currentState?: string;
  calledAt?: number;
}

export interface UpcomingToken {
  id: string;
  displayId?: string;
  customerName?: string;
  queueName?: string;
  serviceName?: string;
  priority?: number;
  currentState?: string;
  createdAt?: string;
  scheduledTime?: string;
  /** Minutes until this ticket's turn, worked out by the server. */
  waitMinutes?: number;
  /** The same for someone who joins now. */
  joinWaitMinutes?: number;
}

export interface TvQueueInfo {
  name: string;
  serviceName?: string;
  locationName?: string;
  timezone?: string;
  status?: string;
}

export interface TvRawVisitRecord {
  id: string;
  displayId?: string;
  ticketNumber?: string;
  priority?: number;
  currentState?: string;
  createdAt?: string;
  scheduledTime?: string;
  waitMinutes?: number;
  joinWaitMinutes?: number;
  resourceName?: string;
  customer?: { name?: string } | null;
  queue?: { name?: string } | null;
  service?: {
    name?: string;
  } | null;
  resource?: { name?: string } | null;
  location?: { name?: string } | null;
}

export interface TvQueueStatusEvent {
  queueId?: string;
  status?: string;
}

export interface TvVisitSocketPayload {
  id?: string;
  visitId?: string;
  displayId?: string;
  customerName?: string;
  queueId?: string;
  queueName?: string;
  locationId?: string;
  locationName?: string;
  serviceId?: string;
  serviceName?: string;
  resourceName?: string;
}

export type TvBranding = (TenantBranding & { logoUrl?: string }) | null;
export type TvPlanFeatures = PlanFeatures | null;

export function formatTvCustomerName(
  rawName: string | undefined,
  mode: TvPrivacyMode,
): string {
  const clean = (rawName || '').trim();
  if (!clean) return 'Guest';
  if (mode === 'TICKET_ONLY') return '';
  if (mode === 'MASKED_NAME') {
    const parts = clean.split(/\s+/);
    if (parts.length === 1) {
      return parts[0].length <= 1 ? '*' : `${parts[0][0]}***`;
    }
    return `${parts[0]} ${parts[parts.length - 1][0].toUpperCase()}.`;
  }
  return clean;
}
