import { Injectable, Logger, Optional } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { RedisService } from '../redis/redis.service';
import { normalizePhoneZA } from '../utils/phone.util';

const STOP_WORDS = [
  'STOP',
  'STOPALL',
  'STOP ALL',
  'UNSUBSCRIBE',
  'OPTOUT',
  'OPT OUT',
  'OPT-OUT',
];
const START_WORDS = [
  'START',
  'UNSTOP',
  'SUBSCRIBE',
  'OPTIN',
  'OPT IN',
  'OPT-IN',
];

/** STOP and START, handled the same way whichever way the number is connected. */
@Injectable()
export class MessagingConsentService {
  private readonly logger = new Logger(MessagingConsentService.name);

  constructor(
    private readonly prisma: PrismaService,
    @Optional() private readonly redis?: RedisService,
  ) {}

  /** Opt-outs saved before they moved to the database. */
  private legacyKey(tenantId: string, phone: string) {
    return `wa_optout:${tenantId}:${phone}`;
  }

  async isOptedOut(tenantId: string, rawPhone: string): Promise<boolean> {
    const phone = normalizePhoneZA(rawPhone);
    const row = await this.prisma.messagingOptOut.findUnique({
      where: { tenantId_phone: { tenantId, phone } },
      select: { id: true },
    });
    if (row) return true;
    try {
      return Boolean(
        await this.redis?.client.get(this.legacyKey(tenantId, phone)),
      );
    } catch {
      return false;
    }
  }

  /**
   * Returns the reply to send when the text was a STOP or START instruction,
   * null when it was an ordinary message.
   */
  async handleKeyword(
    tenant: { id: string; name: string },
    rawPhone: string,
    text: string,
  ): Promise<{ action: 'opted_out' | 'opted_in'; reply: string } | null> {
    const word = text
      .trim()
      .toUpperCase()
      .replace(/[.!]+$/, '');
    const phone = normalizePhoneZA(rawPhone);

    if (STOP_WORDS.includes(word)) {
      await this.prisma.messagingOptOut.upsert({
        where: { tenantId_phone: { tenantId: tenant.id, phone } },
        create: { tenantId: tenant.id, phone },
        update: {},
      });
      this.logger.log(`A customer opted out for tenant ${tenant.id}`);
      return {
        action: 'opted_out',
        reply: `You will no longer get updates from ${tenant.name} on WhatsApp. Reply START at any time to get them again.`,
      };
    }

    // START also resets the assistant, so it only counts as consent after a STOP.
    if (
      START_WORDS.includes(word) &&
      (await this.isOptedOut(tenant.id, phone))
    ) {
      await this.prisma.messagingOptOut.deleteMany({
        where: { tenantId: tenant.id, phone },
      });
      await this.redis?.client
        .del(this.legacyKey(tenant.id, phone))
        .catch(() => undefined);
      return {
        action: 'opted_in',
        reply: `Welcome back. You will get updates from ${tenant.name} on WhatsApp again. Reply STOP at any time to end them.`,
      };
    }
    return null;
  }
}
