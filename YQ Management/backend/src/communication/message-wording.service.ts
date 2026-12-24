import { Injectable, NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import {
  CUSTOMER_MESSAGES,
  customerMessage,
  messageKeys,
  ownMessageWords,
} from '@yq/shared';
import { PrismaService } from '../prisma/prisma.service';
import { savedWords, type OwnWords } from '../notifications/message-words';

const without = (saved: unknown, keys: string[]): Record<string, unknown> =>
  Object.fromEntries(
    Object.entries((saved ?? {}) as Record<string, unknown>).filter(
      ([key]) => !keys.includes(key),
    ),
  );

/** The owner's own wording of the messages to customers. */
@Injectable()
export class MessageWordingService {
  constructor(private readonly prisma: PrismaService) {}

  /** By message; one without own words gives an empty object. */
  async all(tenantId: string): Promise<Record<string, OwnWords>> {
    const tenant = await this.prisma.tenant.findUnique({
      where: { id: tenantId },
      select: { communicationConfig: true },
    });
    const own = await savedWords(
      this.prisma,
      tenantId,
      tenant?.communicationConfig,
    );
    return Object.fromEntries(
      CUSTOMER_MESSAGES.map(({ event }) => [event, own(event)]),
    );
  }

  /** Replaces everything saved for one message. Words like the standard ones are not kept. */
  async save(tenantId: string, event: string, words: OwnWords): Promise<void> {
    const message = customerMessage(event);
    if (message?.event !== event)
      throw new NotFoundException('Unknown message');
    const own = ownMessageWords(message, words);
    const keys = messageKeys(event);

    await this.prisma.$transaction(async (tx) => {
      await tx.whatsAppTemplate.deleteMany({
        where: { tenantId, key: { in: keys } },
      });
      if (own.whatsapp)
        await tx.whatsAppTemplate.create({
          data: {
            tenantId,
            key: event,
            name: message.label,
            content: own.whatsapp,
          },
        });

      const settings = await tx.tenantEmailSettings.findUnique({
        where: { tenantId },
        select: { templateOverrides: true },
      });
      const templateOverrides = {
        ...without(settings?.templateOverrides, keys),
        ...(own.emailSubject || own.emailBody
          ? {
              [event]: { subject: own.emailSubject, customBody: own.emailBody },
            }
          : {}),
      } as Prisma.InputJsonObject;
      if (settings)
        await tx.tenantEmailSettings.update({
          where: { tenantId },
          data: { templateOverrides },
        });
      else if (Object.keys(templateOverrides).length)
        await tx.tenantEmailSettings.create({
          data: {
            tenantId,
            displayName: '',
            replyToEmail: '',
            templateOverrides,
          },
        });

      const tenant = await tx.tenant.findUniqueOrThrow({
        where: { id: tenantId },
        select: { communicationConfig: true },
      });
      const { unifiedTemplateOverrides: _old, ...config } =
        (tenant.communicationConfig ?? {}) as Record<string, unknown>;
      await tx.tenant.update({
        where: { id: tenantId },
        data: {
          communicationConfig: {
            ...config,
            pushTemplateOverrides: {
              ...without(config.pushTemplateOverrides, keys),
              ...(own.alertTitle || own.alertBody
                ? { [event]: { title: own.alertTitle, body: own.alertBody } }
                : {}),
            },
          } as Prisma.InputJsonObject,
        },
      });
    });
  }
}
