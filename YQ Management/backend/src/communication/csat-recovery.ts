import { normalizePhoneZA } from '../utils/phone.util';

/**
 * Post-Visit CSAT & Recovery.
 *
 * Every completed visit gets the same review ask, whatever the wait or the
 * score: review platforms and consumer law forbid asking only the customers
 * likely to be positive. A long wait or a low score never changes what the
 * customer is asked. It alerts the manager privately so they can follow up.
 */

/** Ratings at or below this are treated as a service-recovery case. */
export const LOW_CSAT_MAX_RATING = 3;
export const DEFAULT_LONG_WAIT_MINS = 15;
/** The chat step of a customer who was just asked for a rating. */
export const ASKED_FOR_RATING = 20;

/** The branch's own Google review page, else the one set for the whole business. */
export function googleReviewUrl(visit: {
  location?: { googlePlaceId?: string | null } | null;
  tenant?: {
    emailSettings?: { googleReviewUrl?: string | null } | null;
  } | null;
}): string | null {
  const placeId = visit.location?.googlePlaceId?.trim();
  if (placeId)
    return `https://search.google.com/local/writereview?placeid=${encodeURIComponent(placeId)}`;
  const link = visit.tenant?.emailSettings?.googleReviewUrl?.trim();
  return link && /^https?:\/\//i.test(link) ? link : null;
}

/** The review ask appended to the visit-completed message. Identical for every customer of a branch. */
export function buildReviewAsk(reviewUrl?: string | null): string {
  const ask =
    '\n\n🌟 *How did we do?*\nPlease reply with a number from *1 to 5* to rate your experience (5 being excellent).';
  return reviewUrl
    ? `${ask}\n\nYou can also leave a public review on Google: ${reviewUrl}`
    : ask;
}

/** Whole minutes between joining the queue and being served, or null if either time is unknown. */
export function waitMinutes(
  waitingStart?: Date | string | null,
  serviceStart?: Date | string | null,
): number | null {
  if (!waitingStart || !serviceStart) return null;
  const ms =
    new Date(serviceStart).getTime() - new Date(waitingStart).getTime();
  return Number.isFinite(ms) ? Math.floor(ms / 60000) : null;
}

export function isLowCsat(rating: number): boolean {
  return rating <= LOW_CSAT_MAX_RATING;
}

export function lowScoreAlertBody(rating: number): string {
  return `🚨 Low Score Alert: Customer rated their experience ${rating}/5.`;
}

export function longWaitAlertBody(input: {
  customerName?: string | null;
  displayId?: string | null;
  waitMins: number;
  thresholdMins: number;
}): string {
  const who = input.customerName || 'A customer';
  const ticket = input.displayId ? ` (ticket ${input.displayId})` : '';
  return `⏱️ Long Wait Alert: ${who}${ticket} waited ${input.waitMins} min, above your ${input.thresholdMins} min threshold. Follow up to put it right.`;
}

/** The two Prisma delegates the alert needs; `PrismaService` and a transaction client both satisfy it. */
export interface RecoveryAlertDb {
  customerConversation: { upsert(args: any): Promise<{ id: string }> };
  message: {
    findFirst(args: any): Promise<unknown>;
    create(args: any): Promise<unknown>;
  };
}

export interface RecoveryAlertInput {
  /** Always the tenant that owns the visit, never a value from a request. */
  tenantId: string;
  customerPhone?: string | null;
  visitId?: string | null;
  body: string;
}

/**
 * Files a private, unread system message in the customer's Inbox conversation
 * and tells open dashboards to refresh. Staff see it; the customer never does.
 * Returns false when nothing was filed (no phone number, or already filed for this visit).
 */
export async function raiseRecoveryAlert(
  db: RecoveryAlertDb,
  input: RecoveryAlertInput,
  realtime?: {
    broadcastTenantUpdate(
      tenantId: string,
      event: string,
      payload: unknown,
    ): void;
  },
): Promise<boolean> {
  if (!input.customerPhone) return false;
  const phone = normalizePhoneZA(input.customerPhone);

  if (input.visitId) {
    const existing = await db.message.findFirst({
      where: {
        tenantId: input.tenantId,
        visitId: input.visitId,
        sender: 'SYSTEM',
        body: input.body,
      },
    });
    if (existing) return false;
  }

  const conversation = await db.customerConversation.upsert({
    where: {
      tenantId_customerPhone: {
        tenantId: input.tenantId,
        customerPhone: phone,
      },
    },
    update: {
      lastMessageAt: new Date(),
      unreadCount: { increment: 1 },
      status: 'OPEN',
    },
    create: {
      tenantId: input.tenantId,
      customerPhone: phone,
      status: 'OPEN',
      unreadCount: 1,
    },
  });

  await db.message.create({
    data: {
      tenantId: input.tenantId,
      customerPhone: phone,
      conversationId: conversation.id,
      visitId: input.visitId ?? null,
      body: input.body,
      sender: 'SYSTEM',
      isRead: false,
    },
  });

  realtime?.broadcastTenantUpdate(input.tenantId, 'NEW_INBOX_MESSAGE', {
    phone,
    conversationId: conversation.id,
  });
  return true;
}
