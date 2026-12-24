import type { Prisma } from '@prisma/client';
import { addBillingPeriod } from '../payments/plan-pricing';

/**
 * The only code that may switch a subscription on or move its period forward.
 * Callers are payment handlers that have already verified the money with the
 * provider. Nothing reachable by a workspace owner calls this directly.
 */

export type BillingProviderName = 'OZOW' | 'STRIPE' | 'PAYSTACK' | 'RAZORPAY';
export type BillingInterval = 'monthly' | 'yearly';
export type SubscriptionMeta = Record<string, unknown>;

export interface ScheduledPlanChange {
  planId: string;
  planName: string;
  fromPlanId: string;
  fromPlanName: string;
  effectiveAt: string;
  requestedAt: string;
  /** Stripe price to put back if the owner changes their mind. */
  previousPriceId?: string;
}

export interface PaidActivation {
  tenantId: string;
  planId: string;
  billingInterval: string;
  provider: BillingProviderName;
  kind: 'purchase' | 'renewal';
  metadata?: SubscriptionMeta;
  /** Provider's own period, when it runs the billing cycle. */
  period?: { start: Date; end: Date };
  /** One-off payments made early add to the time already paid for. */
  stackOnCurrentPeriod?: boolean;
  now?: Date;
}

type LifecycleDb = Pick<
  Prisma.TransactionClient,
  'subscription' | 'providerCancellation'
>;

/** Metadata that describes a state the payment has just ended. */
const CLEARED_BY_PAYMENT = [
  'dunning',
  'suspendedAt',
  'cancellationReason',
  'cancelledAt',
  'effectiveDate',
  'cancelAtPeriodEnd',
  'isFree',
  'isComplimentary',
  'isLifetime',
];

export function metaOf(metadata: unknown): SubscriptionMeta {
  return metadata && typeof metadata === 'object' && !Array.isArray(metadata)
    ? { ...(metadata as SubscriptionMeta) }
    : {};
}

export function asJson(value: unknown): Prisma.InputJsonValue {
  return value as Prisma.InputJsonValue;
}

export function stringOf(value: unknown): string | undefined {
  return typeof value === 'string' && value !== '' ? value : undefined;
}

export function normalizeInterval(
  value: string | null | undefined,
): BillingInterval | null {
  const v = (value ?? '').trim().toLowerCase();
  if (v === 'monthly') return 'monthly';
  if (v === 'yearly' || v === 'annual') return 'yearly';
  return null;
}

export function isComplimentary(metadata: unknown): boolean {
  const meta = metaOf(metadata);
  return Boolean(meta.isFree || meta.isComplimentary || meta.isLifetime);
}

export function scheduledChangeOf(
  metadata: unknown,
): ScheduledPlanChange | null {
  const change = metaOf(metadata).scheduledPlanChange;
  return change && typeof change === 'object'
    ? (change as ScheduledPlanChange)
    : null;
}

/** Provider-run subscriptions that would keep charging if left alone. */
export function providerSubscriptionsOf(
  metadata: unknown,
): { provider: 'STRIPE' | 'RAZORPAY'; id: string }[] {
  const meta = metaOf(metadata);
  const refs: { provider: 'STRIPE' | 'RAZORPAY'; id: string }[] = [];
  const stripe = stringOf(meta.stripeSubscriptionId);
  if (stripe) refs.push({ provider: 'STRIPE', id: stripe });
  const razorpay = stringOf(meta.razorpaySubscriptionId);
  if (razorpay) refs.push({ provider: 'RAZORPAY', id: razorpay });
  return refs;
}

/** Metadata once a provider subscription no longer belongs to this workspace. */
export function withoutProviderBilling(metadata: unknown): SubscriptionMeta {
  const meta = metaOf(metadata);
  delete meta.stripeSubscriptionId;
  delete meta.razorpaySubscriptionId;
  delete meta.paystack;
  delete meta.scheduledPlanChange;
  delete meta.dunning;
  meta.recurring = false;
  return meta;
}

/** True when a card is charged automatically at the end of each period. */
export function renewsAutomatically(metadata: unknown): boolean {
  const meta = metaOf(metadata);
  return (
    !isComplimentary(meta) &&
    (providerSubscriptionsOf(meta).length > 0 ||
      (meta.provider === 'PAYSTACK' && Boolean(meta.recurring)))
  );
}

/** Records provider subscriptions to stop. A cron retries until they are. */
export async function queueProviderCancellation(
  db: Pick<Prisma.TransactionClient, 'providerCancellation'>,
  tenantId: string,
  refs: { provider: string; id: string }[],
  reason: string,
): Promise<void> {
  if (refs.length === 0) return;
  await db.providerCancellation.createMany({
    data: refs.map((r) => ({
      tenantId,
      provider: r.provider,
      providerSubscriptionId: r.id,
      reason,
    })),
    skipDuplicates: true,
  });
}

/**
 * Applies a verified payment. Run it in the same transaction that marks the
 * payment COMPLETE, so money is never taken without the plan being switched on.
 */
export async function activatePaidSubscription(
  db: LifecycleDb,
  input: PaidActivation,
): Promise<{ previousPlanId: string | null }> {
  const now = input.now ?? new Date();
  const interval = normalizeInterval(input.billingInterval) ?? 'monthly';
  const existing = await db.subscription.findUnique({
    where: { tenantId: input.tenantId },
  });

  const before = metaOf(existing?.metadata);
  const meta: SubscriptionMeta = { ...before };
  for (const key of CLEARED_BY_PAYMENT) delete meta[key];
  if (input.kind === 'purchase') delete meta.scheduledPlanChange;

  Object.assign(meta, input.metadata, { provider: input.provider });
  if (input.provider !== 'STRIPE') delete meta.stripeSubscriptionId;
  if (input.provider !== 'PAYSTACK') delete meta.paystack;
  if (
    input.provider !== 'RAZORPAY' ||
    input.metadata?.razorpaySubscriptionId === undefined
  ) {
    delete meta.razorpaySubscriptionId;
  }
  if (input.provider === 'OZOW') meta.recurring = false;

  const planChanged = Boolean(existing && existing.planId !== input.planId);
  if (existing && planChanged) {
    meta.upgradedFrom = existing.planId;
    meta.upgradedAt = now.toISOString();
  } else if (input.kind === 'renewal') {
    meta.lastRenewedAt = now.toISOString();
  } else {
    meta.activatedAt = now.toISOString();
  }

  const stacks = Boolean(
    input.stackOnCurrentPeriod &&
    existing &&
    !planChanged &&
    existing.status === 'ACTIVE' &&
    !isComplimentary(before) &&
    normalizeInterval(existing.billingInterval) === interval &&
    existing.currentPeriodEnd > now,
  );
  const start =
    input.period?.start ??
    (stacks && existing ? existing.currentPeriodStart : now);
  const end =
    input.period?.end ??
    addBillingPeriod(
      stacks && existing ? existing.currentPeriodEnd : now,
      interval,
    );

  const data = {
    planId: input.planId,
    status: 'ACTIVE' as const,
    billingInterval: interval,
    currentPeriodStart: start,
    currentPeriodEnd: end,
    nextBillingDate: end,
    trialStartDate: null,
    trialEndDate: null,
    cancelAtPeriodEnd: false,
    cancellationDate: null,
    endedAt: null,
    metadata: asJson(meta),
  };
  await db.subscription.upsert({
    where: { tenantId: input.tenantId },
    update: data,
    create: { tenantId: input.tenantId, ...data },
  });

  const kept = new Set(providerSubscriptionsOf(meta).map((r) => r.id));
  await queueProviderCancellation(
    db,
    input.tenantId,
    providerSubscriptionsOf(before).filter((r) => !kept.has(r.id)),
    'Replaced by a new payment',
  );
  return { previousPlanId: existing?.planId ?? null };
}

/**
 * Moves a workspace to the cheaper plan it asked for, once the period it has
 * paid for is over. Never touches the period itself. Safe to call repeatedly.
 */
export async function applyDuePlanChange(
  db: Pick<Prisma.TransactionClient, 'subscription'>,
  sub: {
    id: string;
    planId: string;
    cancelAtPeriodEnd: boolean;
    metadata: unknown;
  },
  now: Date,
): Promise<ScheduledPlanChange | null> {
  const change = scheduledChangeOf(sub.metadata);
  if (!change || sub.cancelAtPeriodEnd) return null;
  if (new Date(change.effectiveAt) > now) return null;

  const meta = metaOf(sub.metadata);
  delete meta.scheduledPlanChange;
  // Bought something else since asking: the request no longer applies.
  const stale = sub.planId !== change.fromPlanId;
  if (!stale) {
    meta.downgradedFrom = change.fromPlanId;
    meta.downgradedAt = now.toISOString();
  }
  const { count } = await db.subscription.updateMany({
    where: { id: sub.id, planId: sub.planId },
    data: {
      ...(stale ? {} : { planId: change.planId }),
      metadata: asJson(meta),
    },
  });
  return !stale && count === 1 ? change : null;
}
