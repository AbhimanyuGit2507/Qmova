import { BadRequestException } from '@nestjs/common';
import type { Prisma } from '@prisma/client';
import { BILL_INCLUDE, billOf } from '../invoice/visit-bill';
import { portalUrl } from '../utils/portal-url';

/** Written on an unpaid attempt when a newer one took its place. */
export const REPLACED = 'Superseded by new payment intent';
/** Nobody paid within a few minutes. The link still works for what is owed. */
export const LEFT_OPEN = 'Checkout abandoned by customer';

/** "General Consultation, Q021": what the customer sees they are paying for. */
export const paymentFor = (visit: {
  displayId?: string | null;
  service?: { name: string } | null;
}) =>
  [visit.service?.name, visit.displayId].filter(Boolean).join(', ') ||
  'Your visit';

/**
 * The page where a customer pays what is still owed on a visit, or the price
 * of one stage. The gateway is only asked once they open it, so a link that is
 * never opened costs nothing and one that is opened twice still works.
 */
export async function payLink(
  db: Prisma.TransactionClient,
  tenantId: string,
  visitId: string,
  visitStepId?: string | null,
): Promise<{ url: string; amount: number; currency: string }> {
  if (!visitId) throw new BadRequestException('Choose a visit.');
  const visit = await db.visit.findFirst({
    where: { id: visitId, tenantId },
    include: {
      ...BILL_INCLUDE,
      tenant: {
        select: {
          taxConfig: true,
          subdomain: true,
          customPortalDomain: true,
          customPortalDomainStatus: true,
        },
      },
      visitSteps: {
        where: { id: visitStepId ?? '' },
        include: { templateStep: true },
      },
    },
  });
  if (!visit) throw new BadRequestException('Visit not found');
  const bill = billOf(visit);
  const step = visit.visitSteps[0];
  const stepPrice = step?.templateStep?.stepPrice ?? 0;
  const amount = stepPrice || bill.balanceDue;
  if (amount <= 0) {
    throw new BadRequestException('There is nothing left to pay.');
  }
  const currency = (
    (stepPrice && step?.templateStep?.stepPriceCurrency) ||
    bill.currency
  ).toUpperCase();
  const target = { tenantId, visitId, visitStepId: visitStepId ?? null };
  const payment =
    (await db.bookingPayment.findFirst({
      where: { ...target, amount, status: 'PENDING' },
      orderBy: { createdAt: 'desc' },
      select: { id: true },
    })) ??
    (await db.bookingPayment.create({
      data: {
        ...target,
        amount,
        currency,
        // Fees are worked out when they start to pay.
        platformFeeAmount: 0,
        tenantNetAmount: amount,
        status: 'PENDING',
        description: step ? step.name : paymentFor(visit),
      },
      select: { id: true },
    }));
  return {
    url: `${portalUrl(visit.tenant)}/pay/${payment.id}`,
    amount,
    currency,
  };
}
