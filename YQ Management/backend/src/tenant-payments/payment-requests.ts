import type { Prisma } from '@prisma/client';
import { BILL_INCLUDE, billOf } from '../invoice/visit-bill';
import { OPEN_REQUEST, requestUrl } from './pay-link';

/** Nobody will pay for these any more. */
const CALLED_OFF = ['CANCELLED', 'ABANDONED'] as const;
/** Older ones are not chased from here. */
const SHOWN_FOR_DAYS = 90;

const STAGE = {
  select: { status: true, templateStep: { select: { stepPrice: true } } },
} as const;
type Stage = {
  status: string;
  templateStep: { stepPrice: number | null } | null;
} | null;

/** A stage with a price of its own; any other asks for what the visit owes. */
const ownPrice = (stage: Stage) => stage?.templateStep?.stepPrice ?? 0;

/** Customers who were asked for money and have not paid it yet, newest first. */
export async function openRequests(
  db: Prisma.TransactionClient,
  tenantId: string,
  at?: string | { in: string[] },
) {
  const requests = await db.paymentRequest.findMany({
    where: {
      tenantId,
      ...OPEN_REQUEST,
      createdAt: { gt: new Date(Date.now() - SHOWN_FOR_DAYS * 86_400_000) },
      visit: {
        currentState: { notIn: [...CALLED_OFF] },
        ...(at && { locationId: at }),
      },
    },
    orderBy: { createdAt: 'desc' },
    take: 200,
    include: {
      visitStep: STAGE,
      visit: {
        include: {
          ...BILL_INCLUDE,
          customer: { select: { id: true, name: true, phone: true } },
          location: { select: { id: true, name: true, timezone: true } },
          tenant: {
            select: {
              taxConfig: true,
              subdomain: true,
              customPortalDomain: true,
              customPortalDomainStatus: true,
            },
          },
        },
      },
    },
  });
  return requests.flatMap(({ visit, visitStep, ...request }) => {
    // What is owed now, after any part that was paid another way.
    const over =
      visitStep?.status === 'DONE' || visitStep?.status === 'SKIPPED';
    const amount = over ? 0 : ownPrice(visitStep) || billOf(visit).balanceDue;
    if (amount <= 0) return [];
    return {
      id: request.id,
      visitId: request.visitId,
      amount,
      currency: request.currency,
      description: request.description,
      askedAt: request.createdAt,
      url: requestUrl(visit.tenant, request.id),
      customer: visit.customer,
      location: visit.location,
    };
  });
}

/** After money came in: what was asked for and is now paid is settled. */
export async function settleRequests(
  db: Prisma.TransactionClient,
  visitId: string,
  visitStepId?: string | null,
): Promise<void> {
  const open = await db.paymentRequest.findMany({
    where: { visitId, ...OPEN_REQUEST },
    select: { id: true, visitStepId: true, visitStep: STAGE },
  });
  if (open.length === 0) return;
  const visit = await db.visit.findUnique({
    where: { id: visitId },
    include: BILL_INCLUDE,
  });
  const nothingLeft = Boolean(visit && billOf(visit).balanceDue <= 0);
  const paid = open.filter(
    (r) =>
      (r.visitStepId && r.visitStepId === visitStepId) ||
      (nothingLeft && !ownPrice(r.visitStep)),
  );
  if (paid.length === 0) return;
  await db.paymentRequest.updateMany({
    where: { id: { in: paid.map((r) => r.id) }, ...OPEN_REQUEST },
    data: { paidAt: new Date() },
  });
}
