import { Prisma } from '@prisma/client';

/**
 * Durable once-only processing for provider webhooks.
 *
 * Providers retry and sometimes deliver the same event twice. Before acting
 * on an event, claim it: the (provider, eventId) unique key makes the claim
 * atomic across processes. If processing then fails, release the claim so
 * the provider's retry can run it again.
 */

type PrismaLike = {
  processedWebhook: {
    create: (args: any) => Promise<unknown>;
    deleteMany: (args: any) => Promise<unknown>;
  };
};

/** Returns true if this call claimed the event, false if it was already processed. */
export async function claimWebhookEvent(
  prisma: PrismaLike,
  provider: string,
  eventId: string | null | undefined,
): Promise<boolean> {
  // Events without an id cannot be deduplicated; let them through.
  if (!eventId) return true;
  try {
    await prisma.processedWebhook.create({ data: { provider, eventId } });
    return true;
  } catch (err) {
    if (
      err instanceof Prisma.PrismaClientKnownRequestError &&
      err.code === 'P2002'
    ) {
      return false;
    }
    throw err;
  }
}

/** Undo a claim after a processing failure, so a retry is not skipped. */
export async function releaseWebhookEvent(
  prisma: PrismaLike,
  provider: string,
  eventId: string | null | undefined,
): Promise<void> {
  if (!eventId) return;
  await prisma.processedWebhook
    .deleteMany({ where: { provider, eventId } })
    .catch(() => undefined);
}
