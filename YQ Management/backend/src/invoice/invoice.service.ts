import {
  Injectable,
  Logger,
  InternalServerErrorException,
  NotFoundException,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { computeTax, defaultTaxConfigForCurrency } from './tax-engine';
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
    const taxConfig =
      (tenant.taxConfig as any) ||
      defaultTaxConfigForCurrency(visit.service?.priceCurrency);

    const succeededPayment = visit.bookingPayments?.[0];
    const price =
      visit.service.basePrice && visit.service.basePrice > 0
        ? visit.service.basePrice
        : succeededPayment?.amount || 0;
    const qty = 1; // Assuming 1 service booked per visit
    const lineItemSubtotal = price * qty;

    const computed = computeTax(
      lineItemSubtotal,
      taxConfig.country,
      taxConfig.defaultTaxRatePercent || 0,
      taxConfig.taxInclusive || false,
    );

    // Generate Invoice Number safely with transaction locking on tenant counter
    const updatedTenant = await this.prisma.tenant.update({
      where: { id: tenant.id },
      data: { invoiceCounter: { increment: 1 } },
    });

    const prefix = updatedTenant.invoicePrefix || 'INV';
    const year = new Date().getFullYear();
    const sequence = updatedTenant.invoiceCounter.toString().padStart(4, '0');
    const invoiceNumber = `${prefix}-${year}-${sequence}`;

    const lineItemsSnap = [
      {
        name: visit.service.name,
        qty,
        unitPrice: price,
        taxable: true,
      },
    ];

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

  async updateVisitInvoice(
    visitId: string,
    lineItems: any[],
    tenantId?: string,
  ) {
    const invoice = await this.prisma.visitInvoice.findFirst({
      where: { visitId, ...(tenantId ? { tenantId } : {}) },
      include: { tenant: true },
    });

    if (!invoice)
      throw new NotFoundException('Invoice not found for this visit');

    const taxConfig =
      (invoice.tenant.taxConfig as any) || defaultTaxConfigForCurrency();

    let subtotal = 0;
    lineItems.forEach((item) => {
      subtotal += item.unitPrice * item.qty;
    });

    const computed = computeTax(
      subtotal,
      taxConfig.country,
      taxConfig.defaultTaxRatePercent || 0,
      taxConfig.taxInclusive || false,
    );

    const updated = await this.prisma.visitInvoice.update({
      where: { id: invoice.id },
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
      data: {
        lineItems: lineItems as any,
      },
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

    const taxConfig =
      (invoice.tenant?.taxConfig as any) || defaultTaxConfigForCurrency();

    let subtotal = 0;
    mergedSnap.forEach((item) => {
      subtotal += (item.unitPrice || 0) * (item.qty || 1);
    });

    const computed = computeTax(
      subtotal,
      taxConfig.country,
      taxConfig.defaultTaxRatePercent || 0,
      taxConfig.taxInclusive || false,
    );

    const updated = await this.prisma.visitInvoice.update({
      where: { id: invoice.id },
      data: {
        subtotal: Math.round(computed.subtotal),
        totalTax: Math.round(computed.totalTax),
        total: Math.round(computed.total),
        taxLines: computed.taxLines as any,
        lineItemsSnap: mergedSnap as any,
      },
    });

    await this.prisma.visit.update({
      where: { id: visitId },
      data: {
        lineItems: mergedSnap as any,
      },
    });

    return updated;
  }
}
