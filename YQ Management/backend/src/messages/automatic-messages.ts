import type {
  CommunicationLog,
  Message,
  OutboundMessage,
} from '@prisma/client';

/** Answers and chats are saved as messages of their own; codes stay private. */
const NOT_SHOWN = new Set(['REPLY', 'VERIFICATION_CODE', 'OTP']);
const SAME_MESSAGE_MS = 5 * 60_000;

type Shown = Message & {
  isAutomated?: boolean;
  /** Which message it is, for example TICKET_CALLED. */
  automatedType?: string;
  /** FAILED when it never reached the customer. */
  status?: string;
};

/**
 * One conversation, oldest first: what people wrote plus what Qmova sent by
 * itself. A message that WhatsApp also gave back to us is shown once.
 */
export function mergeAutomatic(
  messages: Message[],
  sent: OutboundMessage[],
  older: CommunicationLog[],
): Shown[] {
  const shown: Shown[] = messages.map((m) => ({ ...m }));
  const automatic = [
    ...sent.map((o) => ({
      id: `sent-${o.id}`,
      type: o.eventType ?? '',
      body: o.body,
      phone: o.recipient,
      whatsappId: o.providerMessageId,
      at: o.sentAt ?? o.createdAt,
      failed: o.status === 'FAILED',
      tenantId: o.tenantId,
    })),
    ...older.map((l) => ({
      id: `log-${l.id}`,
      type: l.type,
      body: l.body,
      phone: l.recipient,
      whatsappId: l.providerId,
      at: l.sentAt ?? l.createdAt,
      failed: l.status.toUpperCase() === 'FAILED',
      tenantId: l.tenantId!,
    })),
  ].filter((a) => a.body && !NOT_SHOWN.has(a.type.toUpperCase()));

  for (const a of automatic) {
    const same = shown.find(
      (m) =>
        (a.whatsappId && m.whatsappId === a.whatsappId) ||
        (m.sender !== 'CUSTOMER' &&
          m.body.trim() === a.body!.trim() &&
          Math.abs(m.createdAt.getTime() - a.at.getTime()) < SAME_MESSAGE_MS),
    );
    const about = {
      sender: 'SYSTEM' as const,
      isAutomated: true,
      automatedType: a.type,
      status: a.failed ? 'FAILED' : 'SENT',
    };
    if (same) Object.assign(same, about);
    else
      shown.push({
        id: a.id,
        body: a.body!,
        createdAt: a.at,
        conversationId: null,
        customerPhone: a.phone,
        isRead: true,
        tenantId: a.tenantId,
        visitId: null,
        isDeleted: false,
        whatsappId: a.whatsappId,
        ...about,
      });
  }
  return shown.sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime());
}
