import type { PrismaService } from '../prisma/prisma.service';

/** What a workspace may ask Copilot in a month unless its limits were changed. */
const TOKENS_A_MONTH = 250_000;
const QUESTIONS_A_MONTH = 500;

export function quotaMonth(now = new Date()) {
  const year = now.getUTCFullYear();
  const month = now.getUTCMonth();
  return {
    periodStart: new Date(Date.UTC(year, month, 1)),
    periodEnd: new Date(Date.UTC(year, month + 1, 0, 23, 59, 59, 999)),
  };
}

/** True when this month's questions or words are used up. */
export async function quotaIsUsedUp(
  prisma: PrismaService,
  tenantId: string,
): Promise<boolean> {
  const [tenant, used] = await Promise.all([
    prisma.tenant.findUnique({
      where: { id: tenantId },
      select: { aiConfig: true },
    }),
    prisma.tenantUsage.findUnique({
      where: {
        tenantId_periodStart_periodEnd: { tenantId, ...quotaMonth() },
      },
      select: { tokensUsed: true, aiRequests: true },
    }),
  ]);
  const own = (tenant?.aiConfig ?? {}) as Record<string, unknown>;
  return Boolean(
    used &&
    (used.aiRequests >= Number(own.monthlyRequestQuota ?? QUESTIONS_A_MONTH) ||
      used.tokensUsed >= Number(own.monthlyTokenQuota ?? TOKENS_A_MONTH)),
  );
}

/** Counts a question. One that got no answer costs nothing but its words. */
export async function countAiUse(
  prisma: PrismaService,
  tenantId: string,
  tokens: number,
  answered: boolean,
): Promise<void> {
  const period = quotaMonth();
  const aiRequests = answered ? 1 : 0;
  await prisma.tenantUsage.upsert({
    where: { tenantId_periodStart_periodEnd: { tenantId, ...period } },
    create: { tenantId, ...period, tokensUsed: tokens, aiRequests },
    update: {
      tokensUsed: { increment: tokens },
      aiRequests: { increment: aiRequests },
    },
  });
}
