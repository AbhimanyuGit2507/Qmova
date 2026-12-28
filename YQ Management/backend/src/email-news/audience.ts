import { Prisma } from '@prisma/client';
import type { NewsAudience } from '@yq/shared';

/** Deliveries that count as "got an email from us". */
export const WENT_OUT = [
  'QUEUED',
  'SENDING',
  'SENT',
  'DELIVERED',
  'COMPLAINED',
] as const;

const came = Prisma.sql`COALESCE(v."scheduledTime", v."createdAt")`;
const daysAgo = (days: number) => new Date(Date.now() - days * 86_400_000);

/**
 * The people of one business who may get a campaign, as conditions on
 * "MarketingContact" c. Nobody who stopped, is blocked, was erased, whose
 * address is dead, or who called an email spam.
 */
export function mayGetNews(tenantId: string): Prisma.Sql {
  return Prisma.sql`
    c."tenantId" = ${tenantId} AND c."status" = 'SUBSCRIBED'
    AND NOT EXISTS (SELECT 1 FROM "suppressed_emails" s WHERE s."email" = c."email")
    AND NOT EXISTS (SELECT 1 FROM "Customer" k WHERE k."id" = c."customerId"
      AND (k."isBlocked" OR k."erasedAt" IS NOT NULL))`;
}

/** Narrows it down to what the business chose. */
export function chosen(tenantId: string, a: NewsAudience): Prisma.Sql {
  const visit = (extra: Prisma.Sql) => Prisma.sql`
    SELECT 1 FROM "Visit" v WHERE v."customerId" = c."customerId"
      AND v."tenantId" = ${tenantId} ${extra}`;
  const done = Prisma.sql`AND v."currentState" = 'COMPLETED'`;
  const at = [
    ...(a.locationIds?.length
      ? [Prisma.sql`AND v."locationId" IN (${Prisma.join(a.locationIds)})`]
      : []),
    ...(a.serviceIds?.length
      ? [Prisma.sql`AND v."serviceId" IN (${Prisma.join(a.serviceIds)})`]
      : []),
  ];
  const there = at.length ? Prisma.join(at, ' ') : Prisma.empty;
  const rules: Prisma.Sql[] = [];
  if (at.length && !a.minVisits && !a.seenWithinDays)
    rules.push(Prisma.sql`AND EXISTS (${visit(Prisma.sql`${done} ${there}`)})`);
  if (a.seenWithinDays)
    rules.push(
      Prisma.sql`AND EXISTS (${visit(Prisma.sql`${done} ${there} AND ${came} >= ${daysAgo(a.seenWithinDays)}`)})`,
    );
  if (a.notSeenForDays)
    // Came before, not since, and has nothing booked: "we miss you" would be odd.
    rules.push(Prisma.sql`
      AND EXISTS (${visit(done)})
      AND NOT EXISTS (${visit(Prisma.sql`${done} AND ${came} >= ${daysAgo(a.notSeenForDays)}`)})
      AND NOT EXISTS (${visit(Prisma.sql`AND v."scheduledTime" > now() AND v."currentState" NOT IN ('CANCELLED', 'NO_SHOW')`)})`);
  if (a.minVisits)
    rules.push(Prisma.sql`AND (SELECT count(*) FROM "Visit" v
      WHERE v."customerId" = c."customerId" AND v."tenantId" = ${tenantId}
        ${done} ${there}) >= ${a.minVisits}`);
  if (a.vipOnly)
    rules.push(
      Prisma.sql`AND EXISTS (SELECT 1 FROM "Customer" k WHERE k."id" = c."customerId" AND k."isVip")`,
    );
  return rules.length ? Prisma.join(rules, ' ') : Prisma.empty;
}

/** Leaves out people who already got enough this week. */
export function notTooMuch(tenantId: string, perWeek: number): Prisma.Sql {
  return Prisma.sql`AND (SELECT count(*) FROM "MarketingDelivery" d
    WHERE d."contactId" = c."id" AND d."tenantId" = ${tenantId}
      AND d."status" IN (${Prisma.join([...WENT_OUT])})
      AND COALESCE(d."sentAt", d."createdAt") > ${daysAgo(7)}) < ${perWeek}`;
}

/** Keeps only what we know, with sane numbers. */
export function cleanAudience(raw: unknown): NewsAudience {
  const a = (raw ?? {}) as Record<string, unknown>;
  const ids = (v: unknown) =>
    Array.isArray(v)
      ? v.filter((x): x is string => typeof x === 'string').slice(0, 200)
      : [];
  const days = (v: unknown, max: number) => {
    const n = Math.floor(Number(v));
    return Number.isFinite(n) && n > 0 ? Math.min(n, max) : 0;
  };
  const out: NewsAudience = {};
  if (ids(a.locationIds).length) out.locationIds = ids(a.locationIds);
  if (ids(a.serviceIds).length) out.serviceIds = ids(a.serviceIds);
  if (days(a.seenWithinDays, 3650))
    out.seenWithinDays = days(a.seenWithinDays, 3650);
  if (days(a.notSeenForDays, 3650))
    out.notSeenForDays = days(a.notSeenForDays, 3650);
  if (days(a.minVisits, 1000)) out.minVisits = days(a.minVisits, 1000);
  if (a.vipOnly === true) out.vipOnly = true;
  return out;
}

/** Who gets news from Qmova itself. */
export type PlatformAudience =
  'OWNERS' | 'SUBSCRIBERS' | 'ALL' | `PLAN_${string}`;
