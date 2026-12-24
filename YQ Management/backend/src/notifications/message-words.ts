import {
  customerMessage,
  fillMessage,
  messageKeys,
  withoutLink,
  type MessageFacts,
  type MessageWording,
} from '@yq/shared';
import type { PrismaService } from '../prisma/prisma.service';

/** What the business wrote itself; anything left out keeps the standard words. */
export type OwnWords = Partial<MessageWording>;

/** What the sender wants to say in this case. */
export interface CaseWords {
  /** Standard words for this case, instead of the ones on the Messages page. */
  title?: string;
  message?: string;
  /** Said after the message, whoever wrote it: a reason, a refund, a review link. */
  note?: string;
  /** Last line on WhatsApp. */
  footer?: string;
}

export interface MessageWords {
  whatsapp: string;
  sms: string;
  email: { subject: string; body: string };
  alert: { title: string; body: string };
}

const plain = (text: string) => text.replace(/\*(\S(?:.*?\S)?)\*/g, '$1');
const written = (text: unknown) =>
  typeof text === 'string' && text.trim() ? text : undefined;

type Saved = Record<string, Record<string, unknown> | undefined>;

/** Everything a business wrote itself, by message. */
export async function savedWords(
  prisma: PrismaService,
  tenantId: string,
  communicationConfig: unknown,
): Promise<(event: string) => OwnWords> {
  const [rows, settings] = await Promise.all([
    prisma.whatsAppTemplate.findMany({
      where: { tenantId, isActive: true, active: true },
      select: { key: true, content: true },
    }),
    prisma.tenantEmailSettings.findUnique({
      where: { tenantId },
      select: { templateOverrides: true },
    }),
  ]);
  const chats = new Map(rows.map((r) => [r.key, r.content]));
  const emails = (settings?.templateOverrides ?? {}) as Saved;
  const alerts = ((communicationConfig as Record<string, unknown> | null)
    ?.pushTemplateOverrides ?? {}) as Saved;
  return (event) => {
    const first = (read: (key: string) => unknown) =>
      messageKeys(event)
        .map((key) => written(read(key)))
        .find(Boolean);
    return {
      whatsapp: first((key) => chats.get(key)),
      emailSubject: first((key) => emails[key]?.subject),
      emailBody: first((key) => emails[key]?.customBody),
      alertTitle: first((key) => alerts[key]?.title),
      alertBody: first((key) => alerts[key]?.body),
    };
  };
}

export const ownWords = async (
  prisma: PrismaService,
  tenantId: string,
  event: string,
  communicationConfig: unknown,
): Promise<OwnWords> =>
  (await savedWords(prisma, tenantId, communicationConfig))(event);

/** The finished words for every channel. */
export function messageWords(
  event: string,
  facts: MessageFacts,
  own: OwnWords = {},
  now: CaseWords = {},
): MessageWords {
  const standard = customerMessage(event);
  const title = now.title ?? standard?.title ?? '';
  const body = now.message ?? standard?.body ?? '';
  const tapBody = now.message ?? standard?.emailBody ?? body;

  const fill = (text: string) => fillMessage(text, facts);
  const say = (...parts: (string | undefined)[]) =>
    parts.filter(Boolean).join('\n\n');

  const written = own.whatsapp ?? body;
  const chat = fill(facts.trackingUrl ? written : withoutLink(written));
  return {
    whatsapp: say(chat, now.note, now.footer),
    sms: plain(say(chat, now.note)),
    email: {
      subject: plain(fill(own.emailSubject ?? title)),
      body: say(fill(withoutLink(own.emailBody ?? tapBody)), now.note),
    },
    alert: {
      title: plain(fill(own.alertTitle ?? title)),
      body: plain(say(fill(withoutLink(own.alertBody ?? tapBody)), now.note)),
    },
  };
}
