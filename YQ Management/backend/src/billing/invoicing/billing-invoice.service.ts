import { Injectable, Logger, NotFoundException } from '@nestjs/common';
import { Prisma, type BillingInvoice, type Transaction } from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import type { BillingProfileDto } from './billing-profile.dto';
import {
  type TaxLine,
  invoiceNumber,
  invoiceSeries,
  invoiceTotals,
} from './invoice-tax';
import { type Seller, sellerFromEnv } from './seller.config';

const DAY_MS = 86_400_000;
/** Time an owner has to fill in business details before we issue anyway. */
const DETAILS_GRACE_DAYS = 3;
/** Older payments are only invoiced when someone opens them. */
const AUTO_ISSUE_DAYS = 30;

export interface InvoiceParty {
  name: string;
  address: string[];
  countryCode?: string;
  taxNumber?: string;
  taxLabel?: string;
  registrationNumber?: string;
}

export interface InvoiceDocument {
  /** "Payment receipt" when the seller's details are not configured yet. */
  documentType: string;
  number: string | null;
  issuedAt: Date;
  paidAt: Date;
  currency: string;
  subtotal: number;
  taxAmount: number;
  total: number;
  taxLines: TaxLine[];
  taxNote?: string;
  lines: { description: string; serviceCode?: string; amount: number }[];
  seller: InvoiceParty | null;
  buyer: InvoiceParty;
  paymentRef: string;
}

/** Stored next to the lines so the snapshot stays complete. */
interface StoredLines {
  items: InvoiceDocument['lines'];
  taxNote?: string;
}

const json = (value: unknown) => value as Prisma.InputJsonValue;

@Injectable()
export class BillingInvoiceService {
  private readonly logger = new Logger(BillingInvoiceService.name);

  constructor(private readonly prisma: PrismaService) {}

  async getProfile(tenantId: string) {
    return this.prisma.tenantBillingProfile.findUnique({ where: { tenantId } });
  }

  async saveProfile(tenantId: string, dto: BillingProfileDto) {
    return this.prisma.tenantBillingProfile.upsert({
      where: { tenantId },
      update: { ...dto },
      create: { tenantId, ...dto },
    });
  }

  /** The invoice for one settled payment, issued now if it was not before. */
  async getDocument(
    tenantId: string,
    transactionId: string,
  ): Promise<InvoiceDocument> {
    const tx = await this.prisma.transaction.findFirst({
      where: {
        id: transactionId,
        tenantId,
        status: 'COMPLETE',
        amount: { gt: 0 },
      },
    });
    if (!tx) throw new NotFoundException('No settled payment found');
    const { seller } = sellerFromEnv();
    if (!seller) {
      const issued = await this.prisma.billingInvoice.findUnique({
        where: { transactionId },
      });
      return issued ? this.toDocument(issued) : this.receipt(tx);
    }
    return this.toDocument(await this.issue(tx, seller));
  }

  /**
   * Issues exactly one invoice per payment. The counter moves in the same
   * database transaction as the insert, so two servers can never share a
   * number and a failed insert gives its number back.
   */
  async issue(tx: Transaction, seller: Seller): Promise<BillingInvoice> {
    const where = { transactionId: tx.id };
    const existing = await this.prisma.billingInvoice.findUnique({ where });
    if (existing) return existing;

    const [buyer, items] = await Promise.all([
      this.buyer(tx.tenantId),
      this.lines(tx, seller),
    ]);
    const paidAt = tx.updatedAt;
    const totals = invoiceTotals(tx.amount, paidAt, seller, buyer);
    const issuedAt = new Date();
    const series = invoiceSeries(seller, issuedAt);
    const taxed = totals.documentType === 'Tax Invoice';

    try {
      return await this.prisma.$transaction(async (db) => {
        const [{ lastNumber }] = await db.$queryRaw<{ lastNumber: number }[]>`
          INSERT INTO "BillingInvoiceCounter" ("series", "lastNumber", "updatedAt")
          VALUES (${series}, 1, NOW())
          ON CONFLICT ("series") DO UPDATE
            SET "lastNumber" = "BillingInvoiceCounter"."lastNumber" + 1,
                "updatedAt" = NOW()
          RETURNING "lastNumber"`;
        return db.billingInvoice.create({
          data: {
            tenantId: tx.tenantId,
            transactionId: tx.id,
            series,
            sequence: lastNumber,
            invoiceNumber: invoiceNumber(series, lastNumber),
            documentType: totals.documentType,
            issuedAt,
            paidAt,
            currency: tx.currency,
            subtotal: totals.subtotal,
            taxAmount: totals.taxAmount,
            total: totals.total,
            taxLines: json(totals.taxLines),
            lines: json({ items, taxNote: totals.taxNote }),
            seller: json({
              name: seller.legalName,
              address: seller.address.split('\n'),
              countryCode: seller.countryCode,
              registrationNumber: seller.registrationNumber,
              ...(taxed
                ? {
                    taxNumber: seller.tax?.number,
                    taxLabel: seller.tax?.label,
                  }
                : {}),
            }),
            buyer: json(buyer),
            paymentRef: tx.transactionRef,
          },
        });
      });
    } catch (e) {
      if (
        e instanceof Prisma.PrismaClientKnownRequestError &&
        e.code === 'P2002'
      ) {
        const winner = await this.prisma.billingInvoice.findUnique({ where });
        if (winner) return winner;
      }
      throw e;
    }
  }

  /** Issues invoices for recent payments nobody has opened. */
  async issueMissing(now = new Date()): Promise<number> {
    const { seller } = sellerFromEnv();
    if (!seller) return 0;
    const rows = await this.prisma.$queryRaw<{ id: string }[]>`
      SELECT t."id" FROM "Transaction" t
      LEFT JOIN "BillingInvoice" i ON i."transactionId" = t."id"
      LEFT JOIN "TenantBillingProfile" p ON p."tenantId" = t."tenantId"
      WHERE t."status" = 'COMPLETE' AND t."amount" > 0 AND i."id" IS NULL
        AND t."updatedAt" >= ${new Date(now.getTime() - AUTO_ISSUE_DAYS * DAY_MS)}
        AND (p."legalName" IS NOT NULL
          OR t."updatedAt" < ${new Date(now.getTime() - DETAILS_GRACE_DAYS * DAY_MS)})
      ORDER BY t."updatedAt" ASC
      LIMIT 500`;
    let issued = 0;
    for (const { id } of rows) {
      try {
        const tx = await this.prisma.transaction.findUniqueOrThrow({
          where: { id },
        });
        await this.issue(tx, seller);
        issued++;
      } catch (e) {
        this.logger.error(`Could not issue an invoice for payment ${id}`, e);
      }
    }
    return issued;
  }

  private async buyer(tenantId: string): Promise<InvoiceParty> {
    const [profile, tenant] = await Promise.all([
      this.getProfile(tenantId),
      this.prisma.tenant.findUnique({
        where: { id: tenantId },
        select: { name: true },
      }),
    ]);
    const cityLine = [profile?.city, profile?.region, profile?.postalCode]
      .filter(Boolean)
      .join(', ');
    return {
      name: profile?.legalName || tenant?.name || 'Customer',
      address: [profile?.addressLine1, profile?.addressLine2, cityLine].filter(
        (line): line is string => Boolean(line),
      ),
      countryCode: profile?.countryCode ?? undefined,
      taxNumber: profile?.taxNumber ?? undefined,
    };
  }

  private async lines(
    tx: Transaction,
    seller: Seller | null,
  ): Promise<InvoiceDocument['lines']> {
    const plan = tx.planId
      ? await this.prisma.plan.findUnique({
          where: { id: tx.planId },
          select: { name: true },
        })
      : null;
    const interval =
      (tx.billingInterval ?? '').toLowerCase() === 'yearly'
        ? 'yearly'
        : 'monthly';
    return [
      {
        description: `Qmova ${plan?.name ?? 'subscription'}, ${interval} subscription`,
        serviceCode: seller?.serviceCode,
        amount: tx.amount,
      },
    ];
  }

  private async receipt(tx: Transaction): Promise<InvoiceDocument> {
    const [buyer, lines] = await Promise.all([
      this.buyer(tx.tenantId),
      this.lines(tx, null),
    ]);
    return {
      documentType: 'Payment receipt',
      number: null,
      issuedAt: tx.updatedAt,
      paidAt: tx.updatedAt,
      currency: tx.currency,
      subtotal: tx.amount,
      taxAmount: 0,
      total: tx.amount,
      taxLines: [],
      lines,
      seller: null,
      buyer,
      paymentRef: tx.transactionRef,
    };
  }

  private toDocument(row: BillingInvoice): InvoiceDocument {
    const stored = row.lines as unknown as StoredLines;
    return {
      documentType: row.documentType,
      number: row.invoiceNumber,
      issuedAt: row.issuedAt,
      paidAt: row.paidAt,
      currency: row.currency,
      subtotal: row.subtotal,
      taxAmount: row.taxAmount,
      total: row.total,
      taxLines: row.taxLines as unknown as TaxLine[],
      taxNote: stored.taxNote,
      lines: stored.items,
      seller: row.seller as unknown as InvoiceParty,
      buyer: row.buyer as unknown as InvoiceParty,
      paymentRef: row.paymentRef,
    };
  }
}
