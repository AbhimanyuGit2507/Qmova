import {
  BadRequestException,
  ConflictException,
  Injectable,
  Logger,
  NotFoundException,
  Optional,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { StorageService } from '../upload/storage.service';
import { objectsToCsv } from '../utils/csv.helper';
import { customerBranchWhere } from './customer.service';
import { AuditService } from '../audit/audit.service';
import {
  decryptFields,
  decryptMany,
  encryptFields,
} from '../crypto/field-crypto';
import {
  CLINICAL_TEMPLATES,
  isHealthcareBusiness,
  mergeProfiles,
  readProfile,
} from '../visit/clinical-record.util';
import { alikeName } from '@yq/shared';
import { getPhoneVariants, phoneMatchKey } from '../common/phone.util';

export const TIMELINE_TYPES = [
  'visit',
  'appointment',
  'message',
  'communication',
  'payment',
  'charge',
  'note',
  'review',
] as const;
export type TimelineType = (typeof TIMELINE_TYPES)[number];

export interface TimelineEvent {
  /** Unique across types, e.g. `visit:<id>`. */
  key: string;
  type: TimelineType;
  occurredAt: string;
  title: string;
  detail?: string | null;
  status?: string | null;
  amount?: number | null;
  currency?: string | null;
  refId: string;
  meta?: Record<string, unknown>;
}

const SNIPPET = 140;
const MAX_LIMIT = 100;
const EXPORT_CAP = 5000;
const EXPORT_PAGE = 1000;
const DUPLICATE_SCAN_CAP = 10000;
export const ERASED_NAME = 'Erased customer';

const snippet = (s?: string | null): string | null =>
  s ? (s.length > SNIPPET ? `${s.slice(0, SNIPPET)}…` : s) : null;

function encodeCursor(t: string, k: string): string {
  return Buffer.from(JSON.stringify({ t, k })).toString('base64url');
}
function decodeCursor(c?: string): { t: Date; k: string } | null {
  if (!c) return null;
  try {
    const { t, k } = JSON.parse(Buffer.from(c, 'base64url').toString('utf8'));
    const d = new Date(t);
    if (Number.isNaN(d.getTime()) || typeof k !== 'string') throw new Error();
    return { t: d, k };
  } catch {
    throw new BadRequestException('Invalid cursor');
  }
}

/** Phone and e-mail lookups for message tables (stored as plain strings). */
function contactMatchers(phone?: string | null, email?: string | null) {
  const phones = phone ? getPhoneVariants(phone).variants : [];
  const emails = email ? [email, email.toLowerCase()] : [];
  return { phones, recipients: [...new Set([...phones, ...emails])] };
}

@Injectable()
export class CustomerCrmService {
  private readonly logger = new Logger(CustomerCrmService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    @Optional() private readonly storage?: StorageService,
  ) {}

  private async loadCustomer(id: string, tenantId: string) {
    const customer = await this.prisma.extendedClient.customer.findFirst({
      where: { id, tenantId },
    });
    if (!customer) throw new NotFoundException('Customer not found');
    return customer;
  }

  // --------------------------------------------------------------- timeline

  async timeline(
    id: string,
    tenantId: string,
    opts: {
      cursor?: string;
      limit?: number;
      types?: string[];
      /** Branch-limited callers only see visits/appointments of these branches. */
      locationIds?: string[];
    } = {},
  ) {
    const customer = await this.loadCustomer(id, tenantId);
    const branchFilter = opts.locationIds
      ? { locationId: { in: opts.locationIds } }
      : {};
    const limit = Math.min(Math.max(opts.limit || 30, 1), MAX_LIMIT);
    const cursor = decodeCursor(opts.cursor);
    const wanted = new Set<TimelineType>(
      (opts.types?.length ? opts.types : [...TIMELINE_TYPES]).filter(
        (t): t is TimelineType =>
          (TIMELINE_TYPES as readonly string[]).includes(t),
      ),
    );
    const take = limit + 1;
    const before = (field: string) =>
      cursor ? { [field]: { lte: cursor.t } } : {};
    const { phones, recipients } = customer.erasedAt
      ? { phones: [], recipients: [] }
      : contactMatchers(customer.phone, customer.email);

    const events: TimelineEvent[] = [];
    const p = this.prisma;

    const jobs: Promise<void>[] = [];
    if (wanted.has('visit')) {
      jobs.push(
        p.visit
          .findMany({
            where: {
              tenantId,
              customerId: id,
              ...branchFilter,
              ...before('createdAt'),
            },
            orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
            take,
            select: {
              id: true,
              createdAt: true,
              currentState: true,
              source: true,
              completedAt: true,
              notes: true,
              service: { select: { name: true } },
              location: { select: { name: true } },
            },
          })
          .then((rows) => {
            for (const v of rows) {
              events.push({
                key: `visit:${v.id}`,
                type: 'visit',
                occurredAt: v.createdAt.toISOString(),
                title: `Visit - ${v.service?.name ?? 'Service'}`,
                detail: v.location?.name ?? null,
                status: v.currentState,
                refId: v.id,
                meta: { source: v.source, hasNotes: !!v.notes },
              });
            }
          }),
      );
    }
    if (wanted.has('appointment')) {
      jobs.push(
        p.appointment
          .findMany({
            where: {
              tenantId,
              customerId: id,
              ...branchFilter,
              ...before('scheduledStart'),
            },
            orderBy: [{ scheduledStart: 'desc' }, { id: 'desc' }],
            take,
            select: {
              id: true,
              scheduledStart: true,
              status: true,
              paymentStatus: true,
              service: { select: { name: true } },
              staff: { select: { name: true } },
            },
          })
          .then((rows) => {
            for (const a of rows) {
              events.push({
                key: `appointment:${a.id}`,
                type: 'appointment',
                occurredAt: a.scheduledStart.toISOString(),
                title: `Appointment - ${a.service?.name ?? 'Service'}`,
                detail: a.staff?.name ?? null,
                status: a.status,
                refId: a.id,
                meta: { paymentStatus: a.paymentStatus },
              });
            }
          }),
      );
    }
    if (wanted.has('message') && phones.length) {
      jobs.push(
        p.message
          .findMany({
            where: {
              tenantId,
              customerPhone: { in: phones },
              isDeleted: false,
              ...before('createdAt'),
            },
            orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
            take,
            select: { id: true, createdAt: true, sender: true, body: true },
          })
          .then((rows) => {
            for (const m of rows) {
              events.push({
                key: `message:${m.id}`,
                type: 'message',
                occurredAt: m.createdAt.toISOString(),
                title:
                  m.sender === 'CUSTOMER' ? 'Message received' : 'Message sent',
                detail: snippet(m.body),
                refId: m.id,
                meta: { sender: m.sender },
              });
            }
          }),
      );
    }
    if (wanted.has('communication') && recipients.length) {
      jobs.push(
        p.communicationLog
          .findMany({
            where: {
              tenantId,
              recipient: { in: recipients },
              ...before('createdAt'),
            },
            orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
            take,
            select: {
              id: true,
              createdAt: true,
              channel: true,
              type: true,
              subject: true,
              status: true,
            },
          })
          .then((rows) => {
            for (const c of rows) {
              events.push({
                key: `communication:${c.id}`,
                type: 'communication',
                occurredAt: c.createdAt.toISOString(),
                title: `${c.channel} ${c.type.toLowerCase().replace(/_/g, ' ')}`,
                detail: snippet(c.subject),
                status: c.status,
                refId: c.id,
                meta: { channel: c.channel },
              });
            }
          }),
      );
    }
    if (wanted.has('payment')) {
      jobs.push(
        p.bookingPayment
          .findMany({
            where: { tenantId, customerId: id, ...before('createdAt') },
            orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
            take,
            select: {
              id: true,
              createdAt: true,
              amount: true,
              currency: true,
              status: true,
              method: true,
              refundedAmount: true,
            },
          })
          .then((rows) => {
            for (const x of rows) {
              events.push({
                key: `payment:${x.id}`,
                type: 'payment',
                occurredAt: x.createdAt.toISOString(),
                title: 'Payment',
                detail: x.method ?? null,
                status: x.status,
                amount: x.amount,
                currency: x.currency,
                refId: x.id,
                meta: { refundedAmount: x.refundedAmount },
              });
            }
          }),
      );
    }
    if (wanted.has('charge')) {
      jobs.push(
        p.bookingCharge
          .findMany({
            where: { tenantId, customerId: id, ...before('createdAt') },
            orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
            take,
            select: {
              id: true,
              createdAt: true,
              kind: true,
              amount: true,
              currency: true,
              status: true,
            },
          })
          .then((rows) => {
            for (const x of rows) {
              events.push({
                key: `charge:${x.id}`,
                type: 'charge',
                occurredAt: x.createdAt.toISOString(),
                title: `Charge - ${x.kind.toLowerCase().replace(/_/g, ' ')}`,
                status: x.status,
                amount: x.amount,
                currency: x.currency,
                refId: x.id,
              });
            }
          }),
      );
    }
    if (wanted.has('note')) {
      // Existence only: clinical content never leaves the clinical module.
      jobs.push(
        p.clinicalNote
          .findMany({
            where: { tenantId, customerId: id, ...before('createdAt') },
            orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
            take,
            select: { id: true, createdAt: true, visitId: true },
          })
          .then((rows) => {
            for (const n of rows) {
              events.push({
                key: `note:${n.id}`,
                type: 'note',
                occurredAt: n.createdAt.toISOString(),
                title: 'Clinical note recorded',
                refId: n.id,
                meta: { visitId: n.visitId, clinical: true },
              });
            }
          }),
        p.prescription
          .findMany({
            where: { tenantId, customerId: id, ...before('createdAt') },
            orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
            take,
            select: { id: true, createdAt: true, visitId: true },
          })
          .then((rows) => {
            for (const n of rows) {
              events.push({
                key: `note:rx:${n.id}`,
                type: 'note',
                occurredAt: n.createdAt.toISOString(),
                title: 'Prescription issued',
                refId: n.id,
                meta: { visitId: n.visitId, clinical: true },
              });
            }
          }),
      );
    }
    if (wanted.has('review')) {
      jobs.push(
        p.reviewRequest
          .findMany({
            where: { tenantId, customerId: id, ...before('sentAt') },
            orderBy: [{ sentAt: 'desc' }, { id: 'desc' }],
            take,
            select: {
              id: true,
              sentAt: true,
              completedAt: true,
              status: true,
              rating: true,
              feedback: true,
            },
          })
          .then((rows) => {
            for (const r of rows) {
              const rated = r.rating != null;
              events.push({
                key: `review:${r.id}`,
                type: 'review',
                occurredAt: (r.completedAt ?? r.sentAt).toISOString(),
                title: rated ? `Rated ${r.rating}/5` : 'Review requested',
                status: r.status,
                refId: r.id,
                meta: { rating: r.rating, hasFeedback: !!r.feedback },
              });
            }
          }),
      );
    }
    await Promise.all(jobs);

    events.sort((a, b) =>
      a.occurredAt === b.occurredAt
        ? b.key.localeCompare(a.key)
        : b.occurredAt.localeCompare(a.occurredAt),
    );
    const page = cursor
      ? events.filter((e) => {
          const t = new Date(e.occurredAt).getTime();
          return (
            t < cursor.t.getTime() ||
            (t === cursor.t.getTime() && e.key.localeCompare(cursor.k) < 0)
          );
        })
      : events;
    const items = page.slice(0, limit);
    const last = items[items.length - 1];
    const nextCursor =
      page.length > limit && last
        ? encodeCursor(last.occurredAt, last.key)
        : null;
    return { items, nextCursor };
  }

  // ------------------------------------------------------------- duplicates

  async findDuplicates(tenantId: string, locationIds?: string[]) {
    const rows: any[] = await this.prisma.extendedClient.customer.findMany({
      where: { tenantId, erasedAt: null, ...customerBranchWhere(locationIds) },
      take: DUPLICATE_SCAN_CAP,
      orderBy: { createdAt: 'asc' },
      select: {
        id: true,
        name: true,
        phone: true,
        email: true,
        isVip: true,
        isBlocked: true,
        createdAt: true,
        _count: { select: { visits: true, appointments: true } },
      },
    });

    // Union-find over shared phone / e-mail keys.
    const parent = new Map<string, string>(rows.map((r) => [r.id, r.id]));
    const find = (x: string): string => {
      let r = x;
      while (parent.get(r) !== r) r = parent.get(r)!;
      parent.set(x, r);
      return r;
    };
    const reasons = new Map<string, Set<'phone' | 'email'>>();
    const seen = new Map<string, any[]>();
    const link = (key: string, row: any, why: 'phone' | 'email') => {
      const others = seen.get(key) ?? [];
      seen.set(key, [...others, row]);
      // A family on one phone is not a duplicate.
      for (const other of others.filter((o) => alikeName(o.name, row.name))) {
        parent.set(find(row.id), find(other.id));
        for (const x of [row.id, other.id]) {
          if (!reasons.has(x)) reasons.set(x, new Set());
          reasons.get(x)!.add(why);
        }
      }
    };
    for (const r of rows) {
      const pk = phoneMatchKey(r.phone);
      if (pk) link(`p:${pk}`, r, 'phone');
      const ek = (r.email || '').trim().toLowerCase();
      if (ek) link(`e:${ek}`, r, 'email');
    }

    const groups = new Map<string, any[]>();
    for (const r of rows) {
      const root = find(r.id);
      if (!groups.has(root)) groups.set(root, []);
      groups.get(root)!.push(r);
    }
    return {
      groups: [...groups.values()]
        .filter((g) => g.length > 1)
        .map((g) => {
          const why = new Set<string>();
          g.forEach((c) => reasons.get(c.id)?.forEach((w) => why.add(w)));
          return {
            reasons: [...why],
            customers: g.map((c) => ({
              id: c.id,
              name: c.name,
              phone: c.phone,
              email: c.email,
              isVip: c.isVip,
              isBlocked: c.isBlocked,
              createdAt: c.createdAt,
              visitCount: c._count?.visits ?? 0,
              appointmentCount: c._count?.appointments ?? 0,
            })),
          };
        }),
    };
  }

  // ------------------------------------------------------------------ merge

  async merge(
    fromId: string,
    intoId: string,
    tenantId: string,
    actorId: string | null,
  ) {
    if (!intoId) throw new BadRequestException('intoId is required');
    if (fromId === intoId)
      throw new BadRequestException('Cannot merge a customer into itself');

    // Decrypted view, used for phone-keyed message tables only.
    const [fromView, intoView] = await Promise.all([
      this.loadCustomer(fromId, tenantId),
      this.loadCustomer(intoId, tenantId),
    ]);
    if (fromView.erasedAt || intoView.erasedAt)
      throw new ConflictException('Erased customers cannot be merged');

    const moved = await this.prisma.$transaction(async (tx) => {
      // Raw rows: field values are copied as stored, so strict-privacy
      // encryption stays intact.
      const from = await tx.customer.findFirst({
        where: { id: fromId, tenantId },
      });
      const into = await tx.customer.findFirst({
        where: { id: intoId, tenantId },
      });
      if (!from || !into) throw new NotFoundException('Customer not found');

      const where = { customerId: fromId, tenantId };
      const data = { customerId: intoId };
      const counts: Record<string, number> = {};
      const repoint = async (
        name: string,
        op: Promise<{ count: number }>,
      ): Promise<void> => {
        counts[name] = (await op).count;
      };
      await repoint('visits', tx.visit.updateMany({ where, data }));
      await repoint('appointments', tx.appointment.updateMany({ where, data }));
      await repoint('invoices', tx.visitInvoice.updateMany({ where, data }));
      await repoint('payments', tx.bookingPayment.updateMany({ where, data }));
      await repoint('charges', tx.bookingCharge.updateMany({ where, data }));
      await repoint('reviews', tx.reviewRequest.updateMany({ where, data }));
      await repoint(
        'clinicalNotes',
        tx.clinicalNote.updateMany({ where, data }),
      );
      await repoint(
        'prescriptions',
        tx.prescription.updateMany({ where, data }),
      );
      await repoint('visitRecords', tx.visitRecord.updateMany({ where, data }));
      await repoint(
        'clinicalHistory',
        tx.clinicalRecordVersion.updateMany({ where, data }),
      );
      await repoint(
        'clinicalAccess',
        tx.clinicalAccessLog.updateMany({ where, data }),
      );
      await repoint('waitlist', tx.waitlistEntry.updateMany({ where, data }));
      await repoint('series', tx.appointmentSeries.updateMany({ where, data }));
      await repoint('auditEntries', tx.auditLog.updateMany({ where, data }));

      // One medical profile per customer.
      const [fromProfile, intoProfile] = await Promise.all([
        tx.patientMedicalProfile.findFirst({ where: { customerId: fromId } }),
        tx.patientMedicalProfile.findFirst({ where: { customerId: intoId } }),
      ]);
      if (fromProfile && !intoProfile) {
        await tx.patientMedicalProfile.update({
          where: { id: fromProfile.id },
          data: { customerId: intoId },
        });
        counts.medicalProfile = 1;
      } else if (fromProfile && intoProfile) {
        const union = (a: string[], b: string[]) => [...new Set([...a, ...b])];
        const details = mergeProfiles(
          readProfile(intoProfile),
          readProfile(fromProfile),
        );
        await tx.patientMedicalProfile.update({
          where: { id: intoProfile.id },
          data: {
            ...encryptFields('PatientMedicalProfile', {
              details: { ...details },
            }),
            knownAllergies: [],
            chronicConditions: [],
            pastSurgeries: union(
              intoProfile.pastSurgeries,
              fromProfile.pastSurgeries,
            ),
            familyHistory:
              intoProfile.familyHistory ?? fromProfile.familyHistory,
          },
        });
        await tx.patientMedicalProfile.delete({
          where: { id: fromProfile.id },
        });
        counts.medicalProfile = 1;
      }

      const news = await tx.marketingContact.updateMany({ where, data });
      if (news.count) counts.emailNews = news.count;

      // Phone-keyed conversations follow the survivor's number.
      const fromPhone = fromView.phone as string | null;
      const intoPhone = intoView.phone as string | null;
      if (
        fromPhone &&
        intoPhone &&
        phoneMatchKey(fromPhone) !== phoneMatchKey(intoPhone)
      ) {
        const fromVariants = getPhoneVariants(fromPhone).variants;
        const [fromConv, intoConv] = await Promise.all([
          tx.customerConversation.findFirst({
            where: { tenantId, customerPhone: { in: fromVariants } },
          }),
          tx.customerConversation.findFirst({
            where: { tenantId, customerPhone: intoPhone },
          }),
        ]);
        if (fromConv && intoConv) {
          await tx.message.updateMany({
            where: { conversationId: fromConv.id },
            data: { conversationId: intoConv.id },
          });
          await tx.customerConversation.update({
            where: { id: intoConv.id },
            data: {
              unreadCount: intoConv.unreadCount + fromConv.unreadCount,
              lastMessageAt:
                fromConv.lastMessageAt > intoConv.lastMessageAt
                  ? fromConv.lastMessageAt
                  : intoConv.lastMessageAt,
            },
          });
          await tx.customerConversation.delete({ where: { id: fromConv.id } });
        } else if (fromConv) {
          await tx.customerConversation.update({
            where: { id: fromConv.id },
            data: { customerPhone: intoPhone },
          });
        }
        const msgs = await tx.message.updateMany({
          where: { tenantId, customerPhone: { in: fromVariants } },
          data: { customerPhone: intoPhone },
        });
        counts.messages = msgs.count;
      }

      // Delete first (everything is repointed, so nothing cascades), then
      // fill the survivor: a would-be unique (tenantId, phone) can never clash.
      await tx.customer.delete({ where: { id: fromId } });
      const blank = (v?: string | null) => !v || !v.trim();
      await tx.customer.update({
        where: { id: intoId },
        data: {
          phone: blank(into.phone) ? from.phone : into.phone,
          email: blank(into.email) ? from.email : into.email,
          notes: blank(into.notes) ? from.notes : into.notes,
          isVip: into.isVip || from.isVip,
          isBlocked: into.isBlocked || from.isBlocked,
        },
      });
      return counts;
    });

    await this.audit.log(
      actorId,
      tenantId,
      intoId,
      'CUSTOMER_MERGE',
      'Customer',
      intoId,
      null,
      null,
      200,
      null,
      { mergedFromId: fromId, moved },
    );
    return { mergedFromId: fromId, intoId, moved };
  }

  // ----------------------------------------------------------------- erase

  async erase(
    id: string,
    tenantId: string,
    actorId: string | null,
    confirm: string,
  ) {
    const customer = await this.loadCustomer(id, tenantId);
    if (customer.erasedAt)
      throw new ConflictException('Customer data is already erased');
    const typed = (confirm || '').trim();
    const matchesName =
      !!typed &&
      typed.toLowerCase() === (customer.name || '').trim().toLowerCase();
    const matchesPhone =
      !!customer.phone &&
      !!phoneMatchKey(typed) &&
      phoneMatchKey(typed) === phoneMatchKey(customer.phone);
    if (!matchesName && !matchesPhone)
      throw new BadRequestException(
        'Confirmation does not match the customer name or phone',
      );

    const { phones, recipients } = contactMatchers(
      customer.phone,
      customer.email,
    );
    const token = `erased-${id.slice(0, 8)}`;
    const where = { customerId: id, tenantId };
    const tenant = await this.prisma.tenant.findUnique({
      where: { id: tenantId },
      select: { businessType: true },
    });
    const healthcare = isHealthcareBusiness(tenant?.businessType);

    let files: Array<{ url: string }> = [];
    const redacted = await this.prisma.$transaction(async (tx) => {
      const c: Record<string, number> = {};
      await tx.customer.update({
        where: { id },
        data: {
          name: ERASED_NAME,
          phone: token,
          email: null,
          notes: null,
          erasedAt: new Date(),
        },
      });
      c.visits = (
        await tx.visit.updateMany({
          where,
          data: {
            notes: null,
            feedbackText: null,
            cancelReason: null,
            purpose: null,
            tags: [],
            formResponses: Prisma.DbNull,
            metadata: Prisma.DbNull,
          },
        })
      ).count;
      c.appointments = (
        await tx.appointment.updateMany({
          where,
          data: { customerNotes: null, formData: Prisma.DbNull },
        })
      ).count;
      c.reviews = (
        await tx.reviewRequest.updateMany({ where, data: { feedback: null } })
      ).count;
      await tx.visitInvoice.updateMany({ where, data: { notes: null } });
      await tx.bookingPayment.updateMany({
        where,
        data: { description: null, receiptUrl: null, proofUrl: null },
      });
      await tx.bookingCharge.updateMany({ where, data: { reason: null } });
      await tx.waitlistEntry.updateMany({ where, data: { notes: null } });
      await tx.appointmentSeries.updateMany({ where, data: { notes: null } });
      if (healthcare) {
        // Health records must be kept for years, so they stay, unlinked from
        // the name, and the answer says so.
        const kept = await Promise.all([
          tx.clinicalNote.count({ where }),
          tx.prescription.count({ where }),
          tx.visitRecord.count({ where }),
        ]);
        c.medicalRecordsKept = kept.reduce((a, b) => a + b, 0);
      } else {
        // Vitals, consultation notes and prescriptions are medical records in
        // any business, so they are never deleted here.
        c.visitRecords = (
          await tx.visitRecord.deleteMany({
            where: { ...where, templateKey: { notIn: CLINICAL_TEMPLATES } },
          })
        ).count;
        const attachments = {
          tenantId,
          visit: { customerId: id },
          kind: { not: 'LAB' },
        };
        files = await tx.visitAttachment.findMany({
          where: attachments,
          select: { url: true },
        });
        c.attachments = (
          await tx.visitAttachment.deleteMany({ where: attachments })
        ).count;
        await tx.clinicalRecordVersion.deleteMany({
          where: {
            ...where,
            recordType: {
              startsWith: 'VISIT_RECORD:',
              notIn: CLINICAL_TEMPLATES.map((key) => `VISIT_RECORD:${key}`),
            },
          },
        });
      }

      const mails = [customer.email?.trim().toLowerCase()].filter(
        (e): e is string => !!e,
      );
      const theirs = {
        tenantId,
        OR: [{ customerId: id }, { email: { in: mails } }],
      };
      // Whoever said stop stays on the stop list, or the next import would
      // write to them again. Only the address is kept for that.
      const people = await tx.marketingContact.findMany({ where: theirs });
      const sentTo = [
        ...new Set([...mails, ...people.map((person) => person.email)]),
      ];
      const stopped = people.filter((person) =>
        ['UNSUBSCRIBED', 'COMPLAINED'].includes(person.status),
      );
      await tx.marketingDelivery.updateMany({
        where: { tenantId, email: { in: sentTo } },
        data: { email: token, name: null, contactId: null },
      });
      await tx.marketingContact.updateMany({
        where: { id: { in: stopped.map((person) => person.id) } },
        data: { name: null, customerId: null },
      });
      c.emailNews = (
        await tx.marketingContact.deleteMany({
          where: {
            tenantId,
            id: {
              in: people
                .filter((person) => !stopped.includes(person))
                .map((person) => person.id),
            },
          },
        })
      ).count;
      // Alerts to the team say who came, in words.
      const visits = await tx.visit.findMany({ where, select: { id: true } });
      await tx.teamAlert.deleteMany({
        where: { tenantId, visitId: { in: visits.map((v) => v.id) } },
      });

      if (phones.length) {
        c.messages = (
          await tx.message.updateMany({
            where: { tenantId, customerPhone: { in: phones } },
            data: { body: '[redacted]', customerPhone: token },
          })
        ).count;
        await tx.customerConversation.updateMany({
          where: { tenantId, customerPhone: { in: phones } },
          data: { customerPhone: token },
        });
        await tx.chatSession.deleteMany({
          where: { tenantId, phone: { in: phones } },
        });
        await tx.pushSubscription.deleteMany({
          where: { tenantId, customerPhone: { in: phones } },
        });
      }
      if (recipients.length) {
        await tx.outboundMessage.updateMany({
          where: {
            tenantId,
            OR: [
              { recipient: { in: recipients } },
              { fallbackEmail: { in: recipients } },
            ],
          },
          data: {
            body: null,
            recipient: token,
            fallbackEmail: null,
            fallbackSubject: null,
            heldForReply: false,
          },
        });
        c.communications = (
          await tx.communicationLog.updateMany({
            where: { tenantId, recipient: { in: recipients } },
            data: { body: null, subject: null, recipient: token, error: null },
          })
        ).count;
      }
      return c;
    });

    // After the commit, so a rollback never leaves rows without their files.
    for (const { url } of files) {
      // The address came from a user: only a plain file name in this
      // workspace's own folder may be deleted.
      const [, folder, file] =
        url.match(/\/uploads\/proofs\/([\w-]+)\/([\w-]+\.\w+)$/) ?? [];
      if (!file || folder !== tenantId) continue;
      const key = `proofs/${folder}/${file}`;
      await this.storage?.remove(key).catch((err: Error) => {
        this.logger.error(`Erase could not delete ${key}: ${err.message}`);
      });
    }

    await this.audit.log(
      actorId,
      tenantId,
      id,
      'CUSTOMER_ERASE',
      'Customer',
      id,
      null,
      null,
      200,
      null,
      {
        redacted,
        retained: [
          'monetary records',
          'visit and appointment counts',
          'the address, if they asked for no more email news',
          'clinical records (legal retention)',
        ],
      },
    );
    return { id, erased: true, redacted };
  }

  // ----------------------------------------------------------------- export

  /** The customer list as a spreadsheet file. Erased people are left out. */
  async exportList(
    tenantId: string,
    actorId: string | null,
    locationIds?: string[],
  ): Promise<string> {
    const atBranches = locationIds
      ? { locationId: { in: locationIds } }
      : undefined;
    const rows: Record<string, unknown>[] = [];
    let cursor: string | undefined;
    do {
      const page = await this.prisma.extendedClient.customer.findMany({
        where: {
          tenantId,
          erasedAt: null,
          ...customerBranchWhere(locationIds),
        },
        orderBy: { id: 'asc' },
        take: EXPORT_PAGE,
        ...(cursor ? { cursor: { id: cursor }, skip: 1 } : {}),
        select: {
          id: true,
          name: true,
          phone: true,
          email: true,
          preferredLanguage: true,
          isVip: true,
          createdAt: true,
          _count: { select: { visits: { where: atBranches } } },
          visits: {
            where: atBranches,
            orderBy: { createdAt: 'desc' },
            take: 1,
            select: { createdAt: true },
          },
        },
      });
      for (const c of page)
        rows.push({
          Name: c.name,
          Phone: c.phone,
          Email: c.email,
          Language: c.preferredLanguage,
          VIP: c.isVip ? 'Yes' : '',
          Visits: c._count.visits,
          'Last visit': c.visits[0]?.createdAt.toISOString().slice(0, 10),
          'Customer since': c.createdAt.toISOString().slice(0, 10),
        });
      cursor =
        page.length === EXPORT_PAGE ? page[page.length - 1].id : undefined;
    } while (cursor);

    await this.audit.log(
      actorId,
      tenantId,
      null,
      'CUSTOMER_EXPORT',
      'Customer',
      null,
      null,
      null,
      200,
      null,
      { customers: rows.length },
    );
    // The mark in front makes Excel read names with accents correctly.
    return (
      '\uFEFF' + (rows.length ? objectsToCsv(rows) : 'Name,Phone,Email\r\n')
    );
  }

  async exportData(id: string, tenantId: string, actorId: string | null) {
    const customer = await this.loadCustomer(id, tenantId);
    const { phones, recipients } = customer.erasedAt
      ? { phones: [], recipients: [] }
      : contactMatchers(customer.phone, customer.email);
    const where = { customerId: id, tenantId };
    const take = EXPORT_CAP;
    const p = this.prisma;

    const [
      visits,
      appointments,
      payments,
      charges,
      invoices,
      reviews,
      clinicalNotes,
      prescriptions,
      visitRecords,
      attachments,
      medicalProfile,
      waitlist,
      series,
      messages,
      communications,
    ] = await Promise.all([
      this.prisma.extendedClient.visit.findMany({
        where,
        take,
        orderBy: { createdAt: 'desc' },
        select: {
          id: true,
          createdAt: true,
          source: true,
          currentState: true,
          completedAt: true,
          notes: true,
          purpose: true,
          tags: true,
          rating: true,
          feedbackText: true,
          cancelReason: true,
          formResponses: true,
          metadata: true,
        },
      }),
      p.appointment.findMany({
        where,
        take,
        orderBy: { scheduledStart: 'desc' },
        select: {
          id: true,
          scheduledStart: true,
          scheduledEnd: true,
          status: true,
          paymentStatus: true,
          customerNotes: true,
          formData: true,
          createdAt: true,
        },
      }),
      p.bookingPayment.findMany({
        where,
        take,
        orderBy: { createdAt: 'desc' },
        select: {
          id: true,
          createdAt: true,
          amount: true,
          currency: true,
          status: true,
          method: true,
          description: true,
          refundedAmount: true,
        },
      }),
      p.bookingCharge.findMany({
        where,
        take,
        orderBy: { createdAt: 'desc' },
        select: {
          id: true,
          createdAt: true,
          kind: true,
          amount: true,
          currency: true,
          status: true,
          reason: true,
        },
      }),
      p.visitInvoice.findMany({
        where,
        take,
        orderBy: { createdAt: 'desc' },
        select: {
          id: true,
          invoiceNumber: true,
          createdAt: true,
          total: true,
          currency: true,
          status: true,
          notes: true,
        },
      }),
      p.reviewRequest.findMany({
        where,
        take,
        orderBy: { sentAt: 'desc' },
        select: {
          id: true,
          sentAt: true,
          completedAt: true,
          status: true,
          rating: true,
          feedback: true,
        },
      }),
      p.clinicalNote.findMany({
        where,
        take,
        orderBy: { createdAt: 'desc' },
        select: {
          id: true,
          createdAt: true,
          symptoms: true,
          vitals: true,
          diagnosis: true,
          plan: true,
        },
      }),
      p.prescription.findMany({
        where,
        take,
        orderBy: { createdAt: 'desc' },
        select: { id: true, createdAt: true, medications: true, notes: true },
      }),
      p.visitRecord.findMany({
        where,
        take,
        orderBy: { createdAt: 'desc' },
        select: {
          id: true,
          visitId: true,
          createdAt: true,
          updatedAt: true,
          templateKey: true,
          data: true,
          rows: true,
          isDraft: true,
        },
      }),
      p.visitAttachment.findMany({
        where: { tenantId, visit: { customerId: id } },
        take,
        orderBy: { createdAt: 'desc' },
        select: {
          id: true,
          visitId: true,
          createdAt: true,
          kind: true,
          url: true,
          caption: true,
        },
      }),
      p.patientMedicalProfile.findFirst({
        where: { customerId: id, tenantId },
        select: {
          knownAllergies: true,
          chronicConditions: true,
          pastSurgeries: true,
          familyHistory: true,
          details: true,
        },
      }),
      p.waitlistEntry.findMany({
        where,
        take,
        orderBy: { createdAt: 'desc' },
        select: {
          id: true,
          createdAt: true,
          status: true,
          windowStart: true,
          windowEnd: true,
          notes: true,
        },
      }),
      p.appointmentSeries.findMany({
        where,
        take,
        orderBy: { createdAt: 'desc' },
        select: {
          id: true,
          createdAt: true,
          frequency: true,
          status: true,
          firstStart: true,
          notes: true,
        },
      }),
      phones.length
        ? p.message.findMany({
            where: { tenantId, customerPhone: { in: phones } },
            take,
            orderBy: { createdAt: 'desc' },
            select: { id: true, createdAt: true, sender: true, body: true },
          })
        : Promise.resolve([]),
      recipients.length
        ? p.communicationLog.findMany({
            where: { tenantId, recipient: { in: recipients } },
            take,
            orderBy: { createdAt: 'desc' },
            select: {
              id: true,
              createdAt: true,
              channel: true,
              type: true,
              subject: true,
              body: true,
              status: true,
            },
          })
        : Promise.resolve([]),
    ]);

    if (
      clinicalNotes.length ||
      prescriptions.length ||
      visitRecords.length ||
      medicalProfile
    ) {
      await this.prisma.clinicalAccessLog.create({
        data: {
          tenantId,
          customerId: id,
          action: 'VIEW',
          resource: 'EXPORT',
          userId: actorId,
        },
      });
    }
    const emailNews = await p.marketingContact.findMany({
      where: {
        tenantId,
        OR: [
          { customerId: id },
          ...(customer.email
            ? [{ email: customer.email.trim().toLowerCase() }]
            : []),
        ],
      },
      select: {
        email: true,
        status: true,
        consentText: true,
        consentAt: true,
        confirmedAt: true,
        unsubscribedAt: true,
        events: {
          select: {
            action: true,
            source: true,
            wording: true,
            createdAt: true,
          },
          orderBy: { createdAt: 'asc' },
        },
      },
    });
    await this.audit.log(
      actorId,
      tenantId,
      id,
      'CUSTOMER_EXPORT',
      'Customer',
      id,
      null,
      null,
      200,
      null,
    );

    return {
      exportedAt: new Date().toISOString(),
      customer: {
        id: customer.id,
        name: customer.name,
        phone: customer.phone,
        email: customer.email,
        preferredLanguage: customer.preferredLanguage,
        isVip: customer.isVip,
        isBlocked: customer.isBlocked,
        notes: customer.notes,
        createdAt: customer.createdAt,
        erasedAt: customer.erasedAt,
      },
      visits,
      appointments,
      payments,
      charges,
      invoices,
      reviews,
      emailNews,
      clinicalNotes: decryptMany('ClinicalNote', clinicalNotes),
      prescriptions: decryptMany('Prescription', prescriptions),
      visitRecords: decryptMany('VisitRecord', visitRecords),
      attachments,
      medicalProfile: medicalProfile
        ? decryptFields('PatientMedicalProfile', medicalProfile)
        : null,
      waitlist,
      appointmentSeries: series,
      messages,
      communications,
    };
  }
}
