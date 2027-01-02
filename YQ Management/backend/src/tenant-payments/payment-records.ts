import { PaymentMethod, Prisma } from '@prisma/client';

export const ONLINE = 'ONLINE';
/** Ways to pay that the customer uses on their own phone. */
export const ONLINE_METHODS: PaymentMethod[] = [
  'STRIPE_ONLINE',
  'STRIPE_QR',
  'STRIPE_LINK',
];

export interface PaymentFilter {
  tenantId: string;
  /** One branch, or those this person may see. Nothing: all. */
  at?: string | { in: string[] };
  serviceId?: string;
  status?: string;
  method?: string;
  from?: Date;
  to?: Date;
  search?: string;
}

interface Part {
  id: string;
  name: string;
  revenue: number;
  count: number;
}

const all = (value?: string) => !value || value === 'all';

/**
 * Which payments a filter shows. The page of rows, their number and every total
 * use this one rule, so they cannot disagree.
 */
function matching(f: PaymentFilter): Prisma.Sql {
  const rules: Prisma.Sql[] = [Prisma.sql`p."tenantId" = ${f.tenantId}`];

  if (f.status === 'TO_DECIDE')
    // The same rule as REFUND_TO_DECIDE.
    rules.push(Prisma.sql`p.status = 'SUCCEEDED' AND p.amount > 0
      AND p."refundedAmount" = 0 AND v."currentState" = 'CANCELLED'
      AND (v.metadata #>> '{cancellation,refundRequested}' = 'true'
        OR v.metadata #>> '{cancellation,refundApplicable}' = 'true')`);
  else if (!all(f.status)) rules.push(Prisma.sql`p.status::text = ${f.status}`);
  // Checkouts that nobody finished are no payments.
  else rules.push(Prisma.sql`p.status <> 'CANCELLED'`);

  if (f.method === ONLINE)
    rules.push(
      Prisma.sql`(p.method IS NULL OR p.method::text = ANY(${ONLINE_METHODS}))`,
    );
  else if (!all(f.method)) rules.push(Prisma.sql`p.method::text = ${f.method}`);

  if (f.at) {
    const ids = typeof f.at === 'string' ? [f.at] : f.at.in;
    rules.push(
      Prisma.sql`(v."locationId" = ANY(${ids}) OR a."locationId" = ANY(${ids}))`,
    );
  }
  if (!all(f.serviceId))
    rules.push(
      Prisma.sql`(v."serviceId" = ${f.serviceId} OR a."serviceId" = ${f.serviceId})`,
    );
  if (f.from) {
    rules.push(Prisma.sql`p."createdAt" >= ${f.from}`);
    if (f.to) rules.push(Prisma.sql`p."createdAt" <= ${f.to}`);
  }

  const words = f.search?.trim().toLowerCase();
  if (words) {
    const has = (column: Prisma.Sql) =>
      Prisma.sql`strpos(lower(${column}), ${words}) > 0`;
    rules.push(
      Prisma.sql`(${Prisma.join(
        [
          Prisma.sql`p.description`,
          Prisma.sql`p."stripePaymentIntentId"`,
          Prisma.sql`v."displayId"`,
          Prisma.sql`i."invoiceNumber"`,
          Prisma.sql`vc.name`,
          Prisma.sql`vc.phone`,
          Prisma.sql`vc.email`,
          Prisma.sql`ac.name`,
          Prisma.sql`ac.phone`,
        ].map(has),
        ' OR ',
      )})`,
    );
  }
  return Prisma.sql`
    FROM "BookingPayment" p
    LEFT JOIN "Visit" v ON v.id = p."visitId"
    LEFT JOIN "Appointment" a ON a.id = p."appointmentId"
    LEFT JOIN "VisitInvoice" i ON i."visitId" = v.id
    LEFT JOIN "Customer" vc ON vc.id = v."customerId"
    LEFT JOIN "Customer" ac ON ac.id = a."customerId"
    WHERE ${Prisma.join(rules, ' AND ')}`;
}

/** The payments on one page, newest first. */
export async function paymentIds(
  db: Pick<Prisma.TransactionClient, '$queryRaw'>,
  filter: PaymentFilter,
  page: { limit: number; offset: number },
): Promise<string[]> {
  const rows = await db.$queryRaw<{ id: string }[]>`
    SELECT p.id ${matching(filter)}
    ORDER BY p."createdAt" DESC, p.id
    LIMIT ${page.limit} OFFSET ${page.offset}`;
  return rows.map((r) => r.id);
}

/** Every total for a filter, added up by the database however many there are. */
export async function paymentTotals(
  db: Pick<Prisma.TransactionClient, '$queryRaw'>,
  filter: PaymentFilter,
  taxRatePercent: number,
) {
  const rows = await db.$queryRaw<
    {
      level: number;
      total: number;
      locationId: string | null;
      serviceId: string | null;
      method: string | null;
      revenue: number;
      tax: number;
      paid: number;
      refunds: number;
      refunded: number;
      pending: number;
    }[]
  >`
    WITH found AS (
      SELECT p.status, p.amount, p.method::text AS method,
        -- Refunds from before amounts were noted are REFUNDED with 0.
        CASE WHEN p.status = 'REFUNDED' AND p."refundedAmount" = 0
          THEN p.amount ELSE p."refundedAmount" END AS back,
        COALESCE(v."locationId", a."locationId") AS location_id,
        COALESCE(v."serviceId", a."serviceId") AS service_id,
        i.id AS invoice_id, i.subtotal, i."totalTax" AS invoice_tax
      ${matching(filter)}
    ), counted AS (
      SELECT *, amount - back AS kept,
        status IN ('SUCCEEDED', 'PARTIALLY_REFUNDED')
          AND (amount > back OR back = 0) AS received,
        CASE WHEN method IS NULL OR method = ANY(${ONLINE_METHODS as string[]})
          THEN ${ONLINE} ELSE method END AS paid_by
      FROM found
    ), taxed AS (
      SELECT *, CASE
        WHEN NOT received THEN 0
        -- A part payment carries its own share of the tax (see taxWithin).
        WHEN invoice_id IS NOT NULL THEN
          COALESCE(round(kept::numeric * invoice_tax
            / NULLIF(subtotal + invoice_tax, 0)), 0)
        ELSE round(kept - kept / (1 + ${taxRatePercent}::numeric / 100))
      END AS tax
      FROM counted
    )
    SELECT GROUPING(location_id, service_id, paid_by)::int AS level,
      count(*)::int AS total,
      location_id AS "locationId", service_id AS "serviceId",
      paid_by AS method,
      COALESCE(sum(kept) FILTER (WHERE received), 0)::float8 AS revenue,
      COALESCE(sum(tax), 0)::float8 AS tax,
      (count(*) FILTER (WHERE received))::int AS paid,
      (count(*) FILTER (WHERE back > 0))::int AS refunds,
      COALESCE(sum(back), 0)::float8 AS refunded,
      (count(*) FILTER (WHERE status = 'PENDING'))::int AS pending
    FROM taxed
    GROUP BY GROUPING SETS ((), (location_id), (service_id), (paid_by))`;

  const [EVERYTHING, LOCATION, SERVICE, METHOD] = [7, 3, 5, 6];
  const sum = rows.find((r) => r.level === EVERYTHING);
  const parts = (level: number) =>
    rows
      .filter((r) => r.level === level && r.paid > 0)
      .sort((x, y) => y.revenue - x.revenue);
  return {
    total: sum?.total ?? 0,
    totalRevenue: sum?.revenue ?? 0,
    totalTaxAmount: sum?.tax ?? 0,
    successfulCount: sum?.paid ?? 0,
    refundedCount: sum?.refunds ?? 0,
    refundedAmount: sum?.refunded ?? 0,
    pendingCount: sum?.pending ?? 0,
    byLocation: parts(LOCATION).map((r) => part(r.locationId, r)),
    byService: parts(SERVICE).map((r) => part(r.serviceId, r)),
    byMethod: parts(METHOD).map((r) => ({
      method: r.method ?? ONLINE,
      revenue: r.revenue,
      count: r.paid,
    })),
  };
}

const part = (
  id: string | null,
  r: { revenue: number; paid: number },
): Omit<Part, 'name'> => ({
  id: id ?? 'unknown',
  revenue: r.revenue,
  count: r.paid,
});
