import { Prisma, VisitState } from '@prisma/client';
import { decrypt } from '../utils/encryption.util';

/**
 * What leaves the platform about a visit. An explicit list: whole rows used to
 * be sent, including the staff desk link, the customer's private visit link and
 * clinical notes. Never add tokens, notes, form answers or payment details.
 */
export const webhookVisitSelect = {
  id: true,
  displayId: true,
  tenantId: true,
  customerId: true,
  locationId: true,
  serviceId: true,
  queueId: true,
  appointmentId: true,
  assignedStaffId: true,
  currentState: true,
  source: true,
  language: true,
  tags: true,
  accompanyingGuests: true,
  createdAt: true,
  updatedAt: true,
  scheduledTime: true,
  checkInTime: true,
  waitingStart: true,
  serviceStart: true,
  serviceEnd: true,
  completedAt: true,
  customer: { select: { id: true, name: true, email: true, phone: true } },
  location: { select: { id: true, name: true, timezone: true } },
  service: { select: { id: true, name: true } },
  staff: { select: { id: true, name: true } },
} satisfies Prisma.VisitSelect;

export type WebhookVisit = Prisma.VisitGetPayload<{
  select: typeof webhookVisitSelect;
}>;

const plain = (value: string | null | undefined) =>
  value ? decrypt(value) : (value ?? null);

const FHIR_STATUS: Partial<Record<VisitState, string>> = {
  CREATED: 'planned',
  SCHEDULED: 'planned',
  PENDING_PAYMENT: 'planned',
  WAITING: 'planned',
  CHECKED_IN: 'arrived',
  CALLED: 'arrived',
  ASSIGNED: 'arrived',
  IN_SERVICE: 'in-progress',
  ON_HOLD: 'onleave',
  COMPLETED: 'finished',
  CANCELLED: 'cancelled',
  NO_SHOW: 'cancelled',
  MISSED: 'cancelled',
  ABANDONED: 'cancelled',
};

/** `visit` is null when it was deleted before the event was sent. */
export function buildWebhookBody(
  format: string,
  event: string,
  source: { visitId?: unknown; queueId?: unknown; tenantId: string },
  visit: WebhookVisit | null,
  at: Date,
): string {
  const customer = visit?.customer && {
    ...visit.customer,
    name: plain(visit.customer.name),
    email: plain(visit.customer.email),
    phone: plain(visit.customer.phone),
  };
  const customerName = customer?.name || 'Walk-in';

  if (format === 'FHIR_ENCOUNTER') {
    return JSON.stringify({
      resourceType: 'Encounter',
      id: visit?.id ?? source.visitId,
      status: (visit && FHIR_STATUS[visit.currentState]) ?? 'unknown',
      class: {
        system: 'http://terminology.hl7.org/CodeSystem/v3-ActCode',
        code: 'AMB',
        display: 'ambulatory',
      },
      subject: {
        reference: `Patient/${visit?.customerId ?? 'unknown'}`,
        display: customerName,
      },
      period: {
        start: visit?.serviceStart ?? visit?.createdAt,
        end: visit?.serviceEnd ?? undefined,
      },
      location: [
        {
          location: {
            reference: `Location/${visit?.locationId ?? 'unknown'}`,
            display: visit?.location.name,
          },
          status: 'active',
        },
      ],
    });
  }

  if (format === 'SALESFORCE') {
    return JSON.stringify({
      attributes: { type: 'Visit__c' },
      External_ID__c: visit?.id ?? source.visitId,
      Tenant_ID__c: source.tenantId,
      Customer_Name__c: customerName,
      Status__c: visit?.currentState,
      Service_ID__c: visit?.serviceId,
      Wait_Time_Mins__c:
        visit?.waitingStart && visit.serviceStart
          ? (visit.serviceStart.getTime() - visit.waitingStart.getTime()) /
            60000
          : 0,
    });
  }

  return JSON.stringify({
    event,
    timestamp: at,
    data: {
      visitId: source.visitId,
      queueId: source.queueId,
      tenantId: source.tenantId,
      ...visit,
      ...(customer ? { customer } : {}),
    },
  });
}
