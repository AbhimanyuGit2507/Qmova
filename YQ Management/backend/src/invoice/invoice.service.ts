import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  Logger,
  InternalServerErrorException,
  NotFoundException,
} from '@nestjs/common';
import { BillItemDto } from './dto/update-bill.dto';
import {
  BILL_INCLUDE,
  BillItem,
  billItems,
  billOf,
  paidWith,
  taxFor,
  taxSettings,
} from './visit-bill';
import { PrismaService } from '../prisma/prisma.service';
import { FINAL_STATES } from '../visit/visit-lifecycle';
import {
  assertLocationAllowed,
  getBranchScope,
  type BranchScopedUser,
} from '../membership/branch-scope.util';

@Injectable()
export class InvoiceService {
  private readonly logger = new Logger(InvoiceService.name);

  constructor(private readonly prisma: PrismaService) {}

  async assertVisitInScope(
    user: BranchScopedUser | null | undefined,
    tenantId: string,
    visitId: string,
  ): Promise<void> {
    if (getBranchScope(user).all) return;
    const visit = await this.prisma.visit.findFirst({
      where: { id: visitId, tenantId },
      select: { locationId: true },
    });
    assertLocationAllowed(user, visit?.locationId);
  }

  // ───────────────────────────────────────────────────────────────────────────
  // PLATFORM BILLING INVOICES (Legacy)
  // ───────────────────────────────────────────────────────────────────────────
  async getInvoice(invoiceId: string) {
    return this.prisma.invoice.findUnique({
      where: { id: invoiceId },
      include: { tenant: { select: { name: true } } },
    });
  }

  async listInvoices(tenantId: string, offset = 0, limit = 50) {
    return this.prisma.invoice.findMany({
      where: { tenantId },
      skip: offset,
      take: limit,
      orderBy: { createdAt: 'desc' },
    });
  }

  async generateInvoice(tenantId: string) {
    const tenant = await this.prisma.tenant.findUnique({
      where: { id: tenantId },
      select: { name: true, subdomain: true },
    });

    if (!tenant) {
      throw new InternalServerErrorException('Workspace not found');
    }

    const amount = 0;
    const currency = 'ZAR';

    const invoice = await this.prisma.invoice.create({
      data: {
        tenantId,
        amount,
        currency,
        status: 'DRAFT',
      },
    });

    this.logger.log(
      `Invoice generated: ${invoice.id} for workspace ${tenantId}`,
    );
    return invoice;
  }

  // ───────────────────────────────────────────────────────────────────────────
  // PER-VISIT INVOICES (Taxation-aware)
  // ───────────────────────────────────────────────────────────────────────────

  /** The invoice as it is printed: with the branch address and how it was paid. */
  async visitReceipt(visitId: string, tenantId: string) {
    const invoice = await this.generateVisitInvoice(visitId, tenantId);
    const visit = await this.prisma.visit.findUnique({
      where: { id: visitId },
      select: {
        location: { select: { address: true, city: true } },
        bookingPayments: {
          where: { status: 'SUCCEEDED' },
          select: { amount: true, method: true },
        },
      },
    });
    return {
      ...invoice,
      address: [visit?.location?.address, visit?.location?.city]
        .filter(Boolean)
        .join(', '),
      paidWith: paidWith(visit?.bookingPayments ?? []),
    };
  }

  async generateVisitInvoice(visitId: string, tenantId?: string) {
    const visit = await this.prisma.visit.findFirst({
      where: { id: visitId, ...(tenantId ? { tenantId } : {}) },
      include: {
        tenant: true,
        service: true,
        customer: true,
        bookingPayments: {
          where: { status: 'SUCCEEDED' },
          orderBy: { createdAt: 'desc' },
        },
        visitInvoice: {
          include: {
            customer: true,
            tenant: {
              select: {
                id: true,
                name: true,
                taxConfig: true,
              },
            },
          },
        },
      },
    });

    if (!visit) throw new NotFoundException('Visit not found');
    if (visit.visitInvoice) {
      const inv = visit.visitInvoice as any;
      const totalPaid = (visit.bookingPayments || []).reduce(
        (sum, p) => sum + (p.amount || 0),
        0,
      );
      const isSettled =
        (inv.total > 0 && totalPaid >= inv.total) ||
        (inv.total === 0 && (visit.bookingPayments || []).length > 0);
      const latestPaidAt = visit.bookingPayments?.[0]?.createdAt ?? new Date();

      if (inv.status !== 'PAID' && isSettled) {
        const synced = await this.prisma.visitInvoice.update({
          where: { id: inv.id },
          data: {
            status: 'PAID',
            paidAt: inv.paidAt || latestPaidAt,
            issuedAt: inv.issuedAt || inv.createdAt || new Date(),
          },
          include: {
            customer: true,
            tenant: {
              select: { id: true, name: true, taxConfig: true },
            },
          },
        });
        return {
          ...synced,
          customer: synced.customer || visit.customer,
          tenant: synced.tenant || {
            id: visit.tenant.id,
            name: visit.tenant.name,
            taxConfig: visit.tenant.taxConfig,
          },
        };
      }

      if (inv.status === 'DRAFT') {
        const issued = await this.prisma.visitInvoice.update({
          where: { id: inv.id },
          data: {
            status: 'ISSUED',
            issuedAt: inv.issuedAt || inv.createdAt || new Date(),
          },
          include: {
            customer: true,
            tenant: {
              select: { id: true, name: true, taxConfig: true },
            },
          },
        });
        return {
          ...issued,
          customer: issued.customer || visit.customer,
          tenant: issued.tenant || {
            id: visit.tenant.id,
            name: visit.tenant.name,
            taxConfig: visit.tenant.taxConfig,
          },
        };
      }

      if (!inv.customer && visit.customer) {
        inv.customer = visit.customer;
      }
      if (!inv.tenant && visit.tenant) {
        inv.tenant = {
          id: visit.tenant.id,
          name: visit.tenant.name,
          taxConfig: visit.tenant.taxConfig,
        };
      }
      return inv;
    }

    const tenant = visit.tenant;
    const succeededPayment = visit.bookingPayments?.[0];
    let items = billItems({ ...visit, visitInvoice: null });
    if (!items.length) {
      items = [
        {
          name: visit.service.name,
          quantity: 1,
          unitPrice: succeededPayment?.amount || 0,
        },
      ];
    }
    const computed = taxFor(items, taxSettings(visit));

    // Generate Invoice Number safely with transaction locking on tenant counter
    const updatedTenant = await this.prisma.tenant.update({
      where: { id: tenant.id },
      data: { invoiceCounter: { increment: 1 } },
    });

    const prefix = updatedTenant.invoicePrefix || 'INV';
    const year = new Date().getFullYear();
    const sequence = updatedTenant.invoiceCounter.toString().padStart(4, '0');
    const invoiceNumber = `${prefix}-${year}-${sequence}`;

    const lineItemsSnap = items.map((i) => ({
      name: i.name,
      qty: i.quantity,
      unitPrice: i.unitPrice,
      taxable: true,
    }));

    const totalPaid = (visit.bookingPayments || []).reduce(
      (sum, p) => sum + (p.amount || 0),
      0,
    );
    const computedTotal = Math.round(computed.total);
    const isSettled =
      (computedTotal > 0 && totalPaid >= computedTotal) ||
      (computedTotal === 0 && Boolean(succeededPayment));
    const now = new Date();

    const newInvoice = await this.prisma.visitInvoice.create({
      data: {
        tenantId: tenant.id,
        visitId: visit.id,
        customerId: visit.customerId,
        invoiceNumber,
        currency: visit.service.priceCurrency || 'ZAR',
        status: isSettled ? 'PAID' : 'ISSUED',
        issuedAt: now,
        paidAt: isSettled ? succeededPayment?.createdAt || now : null,
        subtotal: Math.round(computed.subtotal),
        totalTax: Math.round(computed.totalTax),
        total: computedTotal,
        taxLines: computed.taxLines as any,
        lineItemsSnap: lineItemsSnap as any,
      },
      include: {
        customer: true,
        tenant: {
          select: {
            id: true,
            name: true,
            taxConfig: true,
          },
        },
      },
    });

    this.logger.log(
      `Visit Invoice generated: ${newInvoice.invoiceNumber} for visit ${visit.id}`,
    );
    const created = newInvoice as any;
    if (!created.customer && visit.customer) {
      created.customer = visit.customer;
    }
    return created;
  }

  /**
   * Brings the invoice and the visit's balance in line with the payments, after
   * money came in or the bill changed. Part paid stays open.
   */
  async refreshBill(visitId: string) {
    const invoice = await this.generateVisitInvoice(visitId);
    const visit = await this.prisma.visit.findUniqueOrThrow({
      where: { id: visitId },
      include: BILL_INCLUDE,
    });
    const bill = billOf(visit);
    const settled = bill.balanceDue === 0;
    if ((invoice.status === 'PAID') !== settled) {
      await this.prisma.visitInvoice.update({
        where: { id: invoice.id },
        data: {
          status: settled ? 'PAID' : 'ISSUED',
          paidAt: settled ? new Date() : null,
        },
      });
    }
    await this.prisma.visit.update({
      where: { id: visitId },
      data: { balanceDue: bill.balanceDue },
    });
    return bill;
  }

  /** Staff change what is on the bill: parts, extra work, a discount. */
  async updateVisitInvoice(
    visitId: string,
    lineItems: BillItemDto[],
    tenantId: string,
    /** Only people who handle money may make a bill smaller. */
    mayLower: boolean,
  ) {
    const visit = await this.prisma.visit.findFirst({
      where: { id: visitId, tenantId },
      include: BILL_INCLUDE,
    });
    if (!visit) throw new NotFoundException('Visit not found');
    if (FINAL_STATES.includes(visit.currentState)) {
      throw new BadRequestException(
        'This visit is closed, so its bill can no longer change.',
      );
    }
    const items = lineItems.map((i) => ({
      name: i.name.trim(),
      quantity: i.qty,
      unitPrice: i.unitPrice,
    }));
    const sum = (list: BillItem[]) =>
      list.reduce((s, i) => s + i.quantity * i.unitPrice, 0);
    if (sum(items) < 0) {
      throw new BadRequestException('A bill cannot be less than zero.');
    }
    if (!mayLower && sum(items) < sum(billItems(visit))) {
      throw new ForbiddenException(
        'You can add items, but only someone who takes payments can lower a bill.',
      );
    }

    await this.generateVisitInvoice(visitId, tenantId);
    await this.saveItems(
      visitId,
      items.map((i) => ({
        name: i.name,
        qty: i.quantity,
        unitPrice: i.unitPrice,
        taxable: true,
      })),
      taxFor(items, taxSettings(visit)),
    );
    const bill = await this.refreshBill(visitId);
    await this.prisma.outboxEvent.create({
      data: {
        type: 'VISIT_UPDATED',
        payload: { visitId, tenantId, queueId: visit.queueId },
      },
    });
    return bill;
  }

  private async saveItems(
    visitId: string,
    lineItems: object[],
    computed: ReturnType<typeof taxFor>,
  ) {
    const updated = await this.prisma.visitInvoice.update({
      where: { visitId },
      data: {
        subtotal: Math.round(computed.subtotal),
        totalTax: Math.round(computed.totalTax),
        total: Math.round(computed.total),
        taxLines: computed.taxLines as any,
        lineItemsSnap: lineItems as any,
      },
    });
    await this.prisma.visit.update({
      where: { id: visitId },
      data: { lineItems: lineItems as any },
    });
    return updated;
  }

  async appendOrderLineItems(visitId: string, selectedItems: any[]) {
    if (!selectedItems || !selectedItems.length) return;

    let invoice = await this.prisma.visitInvoice.findUnique({
      where: { visitId },
      include: { tenant: true },
    });

    if (!invoice) {
      try {
        invoice = await this.generateVisitInvoice(visitId);
      } catch (e: any) {
        this.logger.warn(
          `Could not generate visit invoice before appending order items: ${e?.message}`,
        );
      }
    }

    if (!invoice) return;

    const existingSnap = Array.isArray(invoice.lineItemsSnap)
      ? (invoice.lineItemsSnap as any[])
      : [];
    const newItems = selectedItems.map((item) => ({
      name: item.name || item.itemName || 'Ordered Item',
      qty: item.qty || item.quantity || 1,
      unitPrice: item.unitPrice ?? 0,
      category: item.category || undefined,
      taxable: true,
      source: 'ORDER_STAGE',
    }));

    const mergedSnap = [
      ...existingSnap.filter((i) => i.source !== 'ORDER_STAGE'),
      ...newItems,
    ];

    const computed = taxFor(
      mergedSnap.map((i) => ({
        name: i.name,
        quantity: i.qty || 1,
        unitPrice: i.unitPrice || 0,
      })),
      taxSettings({ tenant: invoice.tenant }),
    );
    const updated = await this.saveItems(visitId, mergedSnap, computed);
    await this.refreshBill(visitId);
    return updated;
  }
}
