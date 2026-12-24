import { Prisma } from '@prisma/client';

type RawDb = { $executeRaw: (q: Prisma.Sql) => Promise<number> };

export interface AwaitingPayment {
  /** When the service itself was finished. */
  at: string;
  amount: number;
  currency: string;
}

/**
 * The service is done but the money is not in: the front desk takes it from
 * here. The visit stays IN_SERVICE, so every report still counts it as open,
 * and carries this note until the desk records the payment and completes it.
 */
export async function markAwaitingPayment(
  db: RawDb,
  visitId: string,
  tenantId: string,
  bill: { amount: number; currency: string },
  finishedAt: string = new Date().toISOString(),
): Promise<AwaitingPayment> {
  const note = { at: finishedAt, ...bill };
  await db.$executeRaw(
    Prisma.sql`UPDATE "Visit"
      SET "metadata" = COALESCE("metadata", '{}'::jsonb) || jsonb_build_object('awaitingPayment', ${JSON.stringify(note)}::jsonb),
          "balanceDue" = ${bill.amount},
          "updatedAt" = NOW()
      WHERE "id" = ${visitId} AND "tenantId" = ${tenantId}`,
  );
  return note;
}

export function awaitingPayment(
  state: string | null | undefined,
  metadata: unknown,
): AwaitingPayment | null {
  if (state !== 'IN_SERVICE' || !metadata || typeof metadata !== 'object')
    return null;
  const note = (metadata as { awaitingPayment?: AwaitingPayment })
    .awaitingPayment;
  return note && !Number.isNaN(Date.parse(note.at)) ? note : null;
}
