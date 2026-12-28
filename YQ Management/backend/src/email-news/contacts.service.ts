import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { type MarketingContact, Prisma } from '@prisma/client';
import { isEmail } from 'class-validator';
import { defaultOptInText, planFeaturesOf } from '@yq/shared';
import { readLink, signLink } from '../common/signed-link';
import { publicSiteUrl } from '../config/public-identity';
import {
  renderBaseEmailLayout,
  renderEmailButton,
  escapeHtml,
} from '../email/templates/email-base.template';
import {
  MARKETING_COMPLAINT,
  MultiTenantEmailService,
} from '../email/multi-tenant-email.service';
import { brandOf, loadTenantLook, tenantLook } from '../email/tenant-look';
import { PrismaService } from '../prisma/prisma.service';
import { portalUrl } from '../utils/portal-url';

export type ConsentSource =
  'BOOKING' | 'KIOSK' | 'STATUS_PAGE' | 'TEAM' | 'IMPORT' | 'EMAIL_LINK';

export const cleanEmail = (email: unknown): string | null => {
  const e = typeof email === 'string' ? email.trim().toLowerCase() : '';
  return e.length <= 254 && isEmail(e) ? e : null;
};

const DAY = 24 * 60 * 60_000;
const CONFIRM_LINK = 'news-confirm';
export const STOP_LINK = 'news-stop';
export const PLATFORM_STOP_LINK = 'qmova-news-stop';
export const IMPORT_MAX = 2000;

/** Who has seen what: kept with every yes and no. */
export interface Proof {
  source: ConsentSource;
  wording?: string | null;
  ip?: string | null;
  userAgent?: string | null;
  userId?: string | null;
  note?: string | null;
}

@Injectable()
export class ContactsService {
  private readonly logger = new Logger(ContactsService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly mail: MultiTenantEmailService,
  ) {}

  /** Made on first use; two requests at once both get the same one. */
  async settings(tenantId: string) {
    const db = this.prisma.marketingSettings;
    const made = await db.findUnique({ where: { tenantId } });
    if (made) return made;
    await db.createMany({ data: [{ tenantId }], skipDuplicates: true });
    return db.findUniqueOrThrow({ where: { tenantId } });
  }

  private log(contact: MarketingContact, action: string, proof: Proof) {
    return {
      tenantId: contact.tenantId,
      contactId: contact.id,
      action,
      source: proof.source,
      wording: proof.wording ?? null,
      ip: proof.ip?.slice(0, 64) ?? null,
      userAgent: proof.userAgent?.slice(0, 300) ?? null,
      userId: proof.userId ?? null,
      note: proof.note?.slice(0, 500) ?? null,
    };
  }

  // -------------------------------------------------------- customers join

  /** Whether to show the box, and the words next to it. */
  async offer(tenantId: string): Promise<{ show: boolean; text: string }> {
    const tenant = await this.prisma.tenant.findUnique({
      where: { id: tenantId },
      select: {
        name: true,
        marketingSettings: { select: { collect: true, optInText: true } },
        subscriptions: {
          select: {
            status: true,
            metadata: true,
            plan: { select: { features: true } },
          },
        },
      },
    });
    const show =
      tenant?.marketingSettings?.collect === true &&
      ['ACTIVE', 'TRIAL'].includes(tenant.subscriptions?.status ?? '') &&
      planFeaturesOf(tenant).emailMarketing === true;
    return {
      show,
      text: show
        ? tenant.marketingSettings?.optInText?.trim() ||
          defaultOptInText(tenant.name)
        : '',
    };
  }

  /** On the ticket page: not for those who already said yes, or never again. */
  async offerForVisit(accessToken: string) {
    const visit = await this.prisma.visit.findFirst({
      where: { accessToken },
      select: {
        tenantId: true,
        customer: { select: { email: true, isBlocked: true } },
      },
    });
    if (!visit) throw new NotFoundException('Visit not found');
    const offer = await this.offer(visit.tenantId);
    const email = cleanEmail(visit.customer?.email);
    const known =
      offer.show && email
        ? await this.prisma.marketingContact.findUnique({
            where: { tenantId_email: { tenantId: visit.tenantId, email } },
            select: { status: true },
          })
        : null;
    const show = offer.show && !visit.customer?.isBlocked && !known;
    return {
      show,
      text: show ? offer.text : '',
      email: show && email ? mask(email) : null,
    };
  }

  /** Someone ticked the box when they booked or joined; the visit proves who. */
  async joinFromVisit(
    accessToken: string,
    given: { email?: string; source: ConsentSource },
    from: { ip?: string; userAgent?: string },
  ): Promise<{ joined: boolean; confirm: boolean }> {
    const visit = await this.prisma.visit.findFirst({
      where: { accessToken },
      select: {
        tenantId: true,
        customerId: true,
        customer: { select: { name: true, email: true, isBlocked: true } },
      },
    });
    if (!visit) throw new NotFoundException('Visit not found');
    const offer = await this.offer(visit.tenantId);
    const email = cleanEmail(given.email || visit.customer?.email);
    if (!offer.show || visit.customer?.isBlocked)
      return { joined: false, confirm: false };
    if (!email)
      throw new BadRequestException('Please fill in a working email address.');
    return this.join(
      {
        tenantId: visit.tenantId,
        email,
        name: visit.customer?.name,
        customerId: visit.customerId,
      },
      { source: given.source, wording: offer.text, ...from },
    );
  }

  private async join(
    who: {
      tenantId: string;
      email: string;
      name?: string | null;
      customerId?: string | null;
    },
    proof: Proof,
  ): Promise<{ joined: boolean; confirm: boolean }> {
    const { tenantId, email } = who;
    const settings = await this.settings(tenantId);
    const now = new Date();
    const old = await this.prisma.marketingContact.findUnique({
      where: { tenantId_email: { tenantId, email } },
    });
    if (old?.status === 'SUBSCRIBED') return { joined: true, confirm: false };
    // They called an email from this business spam, or the address is dead.
    if (old && ['COMPLAINED', 'BOUNCED'].includes(old.status))
      return { joined: true, confirm: false };
    // Somebody else could type the address of a person who said stop.
    const confirm = settings.confirmFirst || old?.status === 'UNSUBSCRIBED';
    const data = {
      name: who.name?.trim().slice(0, 200) || old?.name || null,
      customerId: who.customerId ?? old?.customerId ?? null,
      status: confirm ? 'PENDING' : 'SUBSCRIBED',
      source: proof.source,
      consentText: proof.wording ?? null,
      consentAt: now,
      unsubscribedAt: null,
      ...(confirm ? {} : { confirmedAt: now }),
    };
    const contact = await this.prisma.marketingContact.upsert({
      where: { tenantId_email: { tenantId, email } },
      update: data,
      create: { tenantId, email, ...data },
    });
    await this.prisma.marketingConsentEvent.create({
      data: this.log(contact, 'ASKED', proof),
    });
    if (confirm) await this.askToConfirm(contact);
    return { joined: true, confirm };
  }

  /** At most once a day, so nobody can fill a stranger's inbox. */
  private async askToConfirm(contact: MarketingContact): Promise<boolean> {
    const now = new Date();
    const { count } = await this.prisma.marketingContact.updateMany({
      where: {
        id: contact.id,
        status: 'PENDING',
        OR: [
          { confirmSentAt: null },
          { confirmSentAt: { lt: new Date(now.getTime() - DAY) } },
        ],
      },
      data: { confirmSentAt: now },
    });
    if (!count) return false;
    const look = await loadTenantLook(this.prisma, contact.tenantId);
    const url = await this.link(
      contact.tenantId,
      signLink(CONFIRM_LINK, [contact.id]),
    );
    const subject = `Please confirm: news from ${look.name}`;
    const text = `You asked for news and offers from ${look.name} by email. Confirm it with this button. If it was not you, do nothing: you will not hear from us.`;
    const sent = await this.mail.sendEmail({
      tenantId: contact.tenantId,
      to: contact.email,
      subject,
      html: renderBaseEmailLayout({
        brand: brandOf(look),
        title: subject,
        preheader: 'One tap and you are on the list.',
        bodyHtml: `<h2 class="heading-text" style="margin:0 0 14px;font-size:22px;line-height:1.3;color:#18181b;">Do you want news from ${escapeHtml(look.name)}?</h2><p class="body-text" style="margin:0 0 8px;font-size:16px;line-height:1.6;color:#334155;">${escapeHtml(text)}</p>${renderEmailButton({ text: 'Yes, send me news', url, bgColor: look.color, textColor: look.onColor })}`,
        reason: 'You get this one email because this address was filled in.',
      }),
      text: `${text}\n\n${url}`,
    });
    if (!sent.success) {
      this.logger.warn(`Confirmation not sent: ${sent.error}`);
      // Lets the next try go out.
      await this.prisma.marketingContact.updateMany({
        where: { id: contact.id, confirmSentAt: now },
        data: { confirmSentAt: null },
      });
    }
    return sent.success;
  }

  /** A page of ours, on the business's own web address when it has one. */
  private async link(tenantId: string, token: string) {
    const tenant = await this.prisma.tenant.findUnique({
      where: { id: tenantId },
      select: {
        subdomain: true,
        customPortalDomain: true,
        customPortalDomainStatus: true,
      },
    });
    return `${tenant ? portalUrl(tenant) : publicSiteUrl()}/news/${token}`;
  }

  // ----------------------------------------------------- links in the email

  private async fromLink(token: string) {
    const stop = readLink(STOP_LINK, token);
    const confirm = stop ? null : readLink(CONFIRM_LINK, token);
    const id = (stop ?? confirm)?.[0];
    const contact =
      id && (await this.prisma.marketingContact.findUnique({ where: { id } }));
    if (!contact)
      throw new NotFoundException('This link does not work any more.');
    return {
      contact,
      kind: stop ? ('stop' as const) : ('confirm' as const),
      deliveryId: stop?.[1],
    };
  }

  async linkInfo(token: string) {
    const ours = readLink(PLATFORM_STOP_LINK, token);
    if (ours) {
      const row = await this.prisma.marketingSubscriber.findUnique({
        where: { email: ours[0] },
      });
      return {
        kind: 'stop' as const,
        business: 'Qmova',
        color: tenantLook(null, null).color,
        logoUrl: null,
        email: mask(ours[0]),
        status: row?.active === false ? 'UNSUBSCRIBED' : 'SUBSCRIBED',
      };
    }
    const { contact, kind } = await this.fromLink(token);
    const look = await loadTenantLook(this.prisma, contact.tenantId);
    return {
      kind,
      business: look.name,
      color: look.color,
      logoUrl: look.logoUrl,
      email: mask(contact.email),
      status: contact.status,
    };
  }

  /** The button: confirms a "yes" or stops the emails. */
  async useLink(token: string, from: { ip?: string; userAgent?: string }) {
    const ours = readLink(PLATFORM_STOP_LINK, token);
    if (ours) {
      await this.platformChoice(ours[0], false);
      return this.linkInfo(token);
    }
    const { contact, kind, deliveryId } = await this.fromLink(token);
    if (kind === 'confirm') {
      if (contact.status === 'PENDING')
        await this.setStatus(contact, 'SUBSCRIBED', 'CONFIRMED', {
          source: 'EMAIL_LINK',
          wording: contact.consentText,
          ...from,
        });
      return this.linkInfo(token);
    }
    if (['SUBSCRIBED', 'PENDING'].includes(contact.status)) {
      await this.setStatus(contact, 'UNSUBSCRIBED', 'UNSUBSCRIBED', {
        source: 'EMAIL_LINK',
        ...from,
      });
      if (deliveryId)
        await this.prisma.marketingDelivery.updateMany({
          where: { id: deliveryId, contactId: contact.id, stoppedAt: null },
          data: { stoppedAt: new Date() },
        });
    }
    return this.linkInfo(token);
  }

  /** They pressed stop by mistake. Only they can undo it. */
  async undoStop(token: string, from: { ip?: string; userAgent?: string }) {
    const ours = readLink(PLATFORM_STOP_LINK, token);
    if (ours) {
      await this.platformChoice(ours[0], true);
      return this.linkInfo(token);
    }
    const { contact, kind } = await this.fromLink(token);
    if (kind === 'stop' && contact.status === 'UNSUBSCRIBED')
      await this.setStatus(contact, 'SUBSCRIBED', 'CONFIRMED', {
        source: 'EMAIL_LINK',
        wording: contact.consentText,
        note: 'Started again after stopping',
        ...from,
      });
    return this.linkInfo(token);
  }

  async stopReason(token: string, reason: string) {
    if (readLink(PLATFORM_STOP_LINK, token)) return { ok: true };
    const { contact, kind } = await this.fromLink(token);
    const last =
      kind === 'stop' &&
      (await this.prisma.marketingConsentEvent.findFirst({
        where: { contactId: contact.id, action: 'UNSUBSCRIBED' },
        orderBy: { createdAt: 'desc' },
      }));
    if (last)
      await this.prisma.marketingConsentEvent.update({
        where: { id: last.id },
        data: { note: reason.trim().slice(0, 500) },
      });
    return { ok: true };
  }

  private platformChoice(email: string, active: boolean) {
    return this.prisma.marketingSubscriber.upsert({
      where: { email },
      update: { active },
      create: { email, active, source: 'EMAIL_LINK' },
    });
  }

  async setStatus(
    contact: MarketingContact,
    status: string,
    action: string,
    proof: Proof,
  ) {
    const now = new Date();
    const { count } = await this.prisma.marketingContact.updateMany({
      where: { id: contact.id, status: { not: status } },
      data: {
        status,
        ...(status === 'SUBSCRIBED'
          ? { confirmedAt: now, unsubscribedAt: null }
          : status === 'UNSUBSCRIBED'
            ? { unsubscribedAt: now }
            : {}),
      },
    });
    if (!count) return;
    await this.prisma.$transaction([
      this.prisma.marketingConsentEvent.create({
        data: this.log(contact, action, proof),
      }),
      // Already waiting to go out: not any more.
      ...(status === 'SUBSCRIBED'
        ? []
        : [
            this.prisma.marketingDelivery.updateMany({
              where: { contactId: contact.id, status: 'QUEUED' },
              data: { status: 'SKIPPED', error: 'Stopped the emails' },
            }),
          ]),
    ]);
  }

  // --------------------------------------------------------------- the team

  async list(
    tenantId: string,
    q: { search?: string; status?: string; page?: number },
  ) {
    const take = 50;
    const search = q.search?.trim();
    const where: Prisma.MarketingContactWhereInput = {
      tenantId,
      ...(q.status ? { status: q.status } : {}),
      ...(search
        ? {
            OR: [
              { email: { contains: search, mode: 'insensitive' } },
              { name: { contains: search, mode: 'insensitive' } },
            ],
          }
        : {}),
    };
    const [rows, total, groups] = await Promise.all([
      this.prisma.marketingContact.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        take,
        skip: Math.max(0, (q.page ?? 1) - 1) * take,
      }),
      this.prisma.marketingContact.count({ where }),
      this.prisma.marketingContact.groupBy({
        by: ['status'],
        where: { tenantId },
        _count: true,
      }),
    ]);
    return {
      rows,
      total,
      pageSize: take,
      counts: Object.fromEntries(groups.map((g) => [g.status, g._count])),
    };
  }

  private async contact(tenantId: string, id: string) {
    const contact = await this.prisma.marketingContact.findFirst({
      where: { id, tenantId },
    });
    if (!contact) throw new NotFoundException('Person not found');
    return contact;
  }

  async history(tenantId: string, id: string) {
    const contact = await this.contact(tenantId, id);
    const [events, emails] = await Promise.all([
      this.prisma.marketingConsentEvent.findMany({
        where: { contactId: contact.id },
        orderBy: { createdAt: 'desc' },
        take: 50,
      }),
      this.prisma.marketingDelivery.findMany({
        where: { contactId: contact.id, tenantId },
        orderBy: { createdAt: 'desc' },
        take: 20,
        select: {
          id: true,
          status: true,
          sentAt: true,
          campaign: { select: { name: true } },
        },
      }),
    ]);
    return { contact, events, emails };
  }

  /** The team adds someone who said yes to them. */
  async add(
    tenantId: string,
    userId: string,
    data: { email: string; name?: string; how: string; customerId?: string },
  ) {
    const email = cleanEmail(data.email);
    if (!email)
      throw new BadRequestException('This email address is not right.');
    const old = await this.prisma.marketingContact.findUnique({
      where: { tenantId_email: { tenantId, email } },
    });
    if (old?.status === 'SUBSCRIBED')
      throw new ConflictException('This person already gets your news.');
    if (old && old.status !== 'PENDING')
      throw new ForbiddenException(
        old.status === 'BOUNCED'
          ? 'Emails to this address came back. Ask for another address.'
          : 'This person stopped your emails. Only they can start them again, by ticking the box when they book.',
      );
    const customer = data.customerId
      ? await this.prisma.customer.findFirst({
          where: { id: data.customerId, tenantId, erasedAt: null },
          select: { id: true, name: true },
        })
      : await this.customerWith(tenantId, email);
    const now = new Date();
    const row = {
      name: data.name?.trim().slice(0, 200) || customer?.name || null,
      customerId: customer?.id ?? null,
      status: 'SUBSCRIBED',
      source: 'TEAM',
      consentText: data.how.trim().slice(0, 500),
      consentAt: now,
      confirmedAt: now,
    };
    const contact = await this.prisma.marketingContact.upsert({
      where: { tenantId_email: { tenantId, email } },
      update: row,
      create: { tenantId, email, ...row },
    });
    await this.prisma.marketingConsentEvent.create({
      data: this.log(contact, 'ADDED', {
        source: 'TEAM',
        userId,
        wording: data.how,
      }),
    });
    return contact;
  }

  private customerWith(tenantId: string, email: string) {
    return this.prisma.customer.findFirst({
      where: {
        tenantId,
        erasedAt: null,
        email: { equals: email, mode: 'insensitive' },
      },
      select: { id: true, name: true },
    });
  }

  /** A list from another program. People who said stop are never added again. */
  async import(
    tenantId: string,
    userId: string,
    data: { rows: { email: string; name?: string }[]; how: string },
  ) {
    const seen = new Map<string, string | null>();
    let wrong = 0;
    for (const row of data.rows) {
      const email = cleanEmail(row.email);
      if (!email) wrong++;
      else if (!seen.has(email))
        seen.set(email, row.name?.trim().slice(0, 200) || null);
    }
    const emails = [...seen.keys()];
    const [known, blocked] = await Promise.all([
      this.prisma.marketingContact.findMany({
        where: { tenantId, email: { in: emails } },
        select: { email: true },
      }),
      this.prisma.suppressedEmail.findMany({
        where: { email: { in: emails } },
        select: { email: true },
      }),
    ]);
    const skip = new Set([...known, ...blocked].map((r) => r.email));
    const fresh = emails.filter((e) => !skip.has(e));
    const customers = await this.prisma.customer.findMany({
      where: {
        tenantId,
        erasedAt: null,
        email: { in: fresh, mode: 'insensitive' },
      },
      select: { id: true, email: true },
    });
    const idOf = new Map(
      customers.map((c) => [c.email!.trim().toLowerCase(), c.id]),
    );
    const now = new Date();
    const added = await this.prisma.$transaction(async (tx) => {
      const rows = await tx.marketingContact.createManyAndReturn({
        data: fresh.map((email) => ({
          tenantId,
          email,
          name: seen.get(email),
          customerId: idOf.get(email) ?? null,
          status: 'SUBSCRIBED',
          source: 'IMPORT',
          consentText: data.how.trim().slice(0, 500),
          consentAt: now,
          confirmedAt: now,
        })),
        skipDuplicates: true,
      });
      await tx.marketingConsentEvent.createMany({
        data: rows.map((c) =>
          this.log(c, 'ADDED', { source: 'IMPORT', userId, wording: data.how }),
        ),
      });
      return rows.length;
    });
    return {
      added,
      known: known.length,
      blocked: new Set(blocked.map((b) => b.email)).size,
      wrong,
    };
  }

  /** A customer asked the team to stop. */
  async stop(tenantId: string, userId: string, id: string) {
    const contact = await this.contact(tenantId, id);
    if (['SUBSCRIBED', 'PENDING'].includes(contact.status))
      await this.setStatus(contact, 'UNSUBSCRIBED', 'UNSUBSCRIBED', {
        source: 'TEAM',
        userId,
      });
    return this.contact(tenantId, id);
  }

  async stopLink(tenantId: string, contactId: string, deliveryId: string) {
    return this.link(tenantId, signLink(STOP_LINK, [contactId, deliveryId]));
  }

  /** From Amazon: the address is dead, or its owner called the email spam. */
  async stopFor(
    email: string,
    why: 'BOUNCED' | 'COMPLAINED',
    tenantId: string | null,
    note?: string,
  ) {
    if (why === 'BOUNCED')
      await this.mail.suppressEmail(
        email,
        'HARD_BOUNCE',
        tenantId ?? undefined,
      );
    // Keeps an older, stricter reason.
    else
      await this.prisma.suppressedEmail.createMany({
        data: [{ email, reason: MARKETING_COMPLAINT, tenantId }],
        skipDuplicates: true,
      });
    const contacts = await this.prisma.marketingContact.findMany({
      where: { email, ...(tenantId ? { tenantId } : {}) },
    });
    for (const c of contacts)
      await this.setStatus(c, why, why, { source: 'EMAIL_LINK', note });
    if (!tenantId) await this.platformChoice(email, false);
  }
}

/** th***@example.com: enough to recognise, not enough to collect. */
export const mask = (email: string) =>
  email.replace(/^(.{1,2})[^@]*(@.*)$/, '$1***$2');
