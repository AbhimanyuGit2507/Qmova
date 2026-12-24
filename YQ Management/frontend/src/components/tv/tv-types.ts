import type { PlanFeatures, TenantBranding } from '@yq/shared';

export type TvPrivacyMode = 'FULL_NAME' | 'MASKED_NAME' | 'TICKET_ONLY';

export interface CalledToken {
  id: string;
  displayId?: string;
  customerName?: string;
  /** The person or room to go to; empty for the front desk. */
  resourceName?: string;
  serviceName?: string;
  locationName?: string;
  currentState?: string;
  /** When it was called, as the server wrote it down. */
  calledAt?: string;
}

export interface UpcomingToken {
  id: string;
  displayId?: string;
  customerName?: string;
  serviceName?: string;
  currentState?: string;
  scheduledTime?: string;
  /** Minutes until this ticket's turn, worked out by the server. */
  waitMinutes?: number;
  /** The same for someone who joins now. */
  joinWaitMinutes?: number;
}

export interface TvQueueInfo {
  name: string;
  locationName?: string;
  timezone?: string;
}

export interface TvRawVisitRecord {
  id: string;
  displayId?: string;
  ticketNumber?: string;
  currentState?: string;
  scheduledTime?: string;
  waitMinutes?: number;
  joinWaitMinutes?: number;
  calledAt?: string | null;
  calledTo?: string | null;
  customer?: { name?: string } | null;
  service?: {
    name?: string;
  } | null;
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
  calledAt?: string;
}

export type TvBranding = (TenantBranding & { logoUrl?: string }) | null;
export type TvPlanFeatures = PlanFeatures | null;
