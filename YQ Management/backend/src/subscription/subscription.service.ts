import {
  BadRequestException,
  Injectable,
  NotFoundException,
  Logger,
} from '@nestjs/common';
import {
  type Prisma,
  Subscription,
  Plan,
  SubscriptionStatus,
} from '@prisma/client';
import { addDays, startOfDay } from 'date-fns';
import { fromZonedTime, toZonedTime } from 'date-fns-tz';
import { PrismaService } from '../prisma/prisma.service';
import { BillingException } from '../billing/errors/billing-exceptions';
import { EmailService } from '../email/email.service';
import { resolvePlanAmountMinor } from '../payments/plan-pricing';
import {
  CancelSubscriptionDto,
  DowngradeSubscriptionDto,
} from './dto/subscription.dto';
import { freezeLimits, rebalanceQuota } from './quota';
import {
  type ScheduledPlanChange,
  type SubscriptionMeta,
  applyDuePlanChange,
  asJson,
  isComplimentary as isComplimentaryGrant,
  metaOf,
  normalizeInterval,
  scheduledChangeOf,
  stringOf,
  renewsAutomatically,
} from './subscription-lifecycle';
import { SubscriptionProviderGateway } from './subscription-provider.gateway';

const ticketsBetween = (
  tenantId: string,
  from: Date,
  to: Date,
): Prisma.VisitWhereInput => ({
  tenantId,
  OR: [
    { scheduledTime: { gte: from, lt: to } },
    { scheduledTime: null, createdAt: { gte: from, lt: to } },
  ],
});

@Injectable()
export class SubscriptionService {
  private readonly logger = new Logger(SubscriptionService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly emailService: EmailService,
    private readonly gateway: SubscriptionProviderGateway,
  ) {}

  async getSubscription(tenantId: string): Promise<
    | (Subscription & {
        plan: Plan;
        effectiveRenewalDate?: Date | null;
        isComplimentary?: boolean;
        autoRenews?: boolean;
      })
    | null
  > {
    let sub = await this.prisma.subscription.findUnique({
      where: { tenantId },
      include: {
        plan: true,
      },
    });

    const effectiveEndDate = sub?.trialEndDate || sub?.currentPeriodEnd;
    if (
      sub &&
      sub.status === SubscriptionStatus.TRIAL &&
      effectiveEndDate &&
      new Date(effectiveEndDate) <= new Date()
    ) {
      const expired = await this.expireTrial(tenantId);
      if (expired) {
        sub = expired as any;
      }
    }

    if (!sub) return null;

    const subMeta = (sub.metadata as any) || {};
    const isComplimentary = Boolean(subMeta.isFree || sub.plan?.price === 0);
    const effectiveRenewalDate =
      sub.nextBillingDate || sub.renewalDate || sub.currentPeriodEnd || null;

    const rawPlanFeatures = sub.plan?.features;
    const planFeatures =
      typeof rawPlanFeatures === 'string'
        ? JSON.parse(rawPlanFeatures)
        : (rawPlanFeatures as Record<string, unknown>) || {};
    const customFeatures =
      (subMeta.customFeatures as Record<string, unknown>) || {};
    const effectiveFeatures: Record<string, boolean> = {};
    for (const [k, v] of Object.entries({
      ...planFeatures,
      ...customFeatures,
    })) {
      if (v !== null && v !== undefined) effectiveFeatures[k] = Boolean(v);
    }

    const rawPlanLimits = sub.plan?.limits;
    const planLimits =
      typeof rawPlanLimits === 'string'
        ? JSON.parse(rawPlanLimits)
        : (rawPlanLimits as Record<string, unknown>) || {};
    const customLimits =
      (subMeta.customLimits as Record<string, unknown>) || {};
    const effectiveLimits = { ...planLimits, ...customLimits };

    // The same day as checkTickets uses: the one on the clock of the business.
    const branch = await this.prisma.location.findFirst({
      where: { tenantId },
      orderBy: { createdAt: 'asc' },
      select: { timezone: true },
    });
    const tz = branch?.timezone || 'UTC';
    const localStart = startOfDay(toZonedTime(new Date(), tz));
    const todayStart = fromZonedTime(localStart, tz);
    const todayEnd = fromZonedTime(addDays(localStart, 1), tz);

    const monthStart = new Date();
    monthStart.setDate(1);
    monthStart.setHours(0, 0, 0, 0);

    const [tokensToday, tokensThisMonth] = await Promise.all([
      this.prisma.visit.count({
        where: ticketsBetween(tenantId, todayStart, todayEnd),
      }),
      this.prisma.visit.count({
        where: { tenantId, createdAt: { gte: monthStart } },
      }),
    ]);

    return {
      ...sub,
      effectiveRenewalDate,
      isComplimentary,
      autoRenews: renewsAutomatically(sub.metadata),
      effectiveFeatures,
      effectiveLimits,
      liveUsage: {
        tokensToday,
        tokensThisMonth,
      },
    } as any;
  }

  async getEffectiveFeatures(
    tenantId: string,
  ): Promise<Record<string, boolean>> {
    const sub = await this.getSubscription(tenantId);
    if (!sub || !sub.plan) return {};
    return ((sub as any).effectiveFeatures as Record<string, boolean>) || {};
  }

  async requireFeature(
    tenantId: string,
    featureKey: string,
    featureLabel?: string,
  ): Promise<void> {
    const sub = await this.getSubscription(tenantId);
    if (!sub || !sub.plan) {
      throw new BillingException(
        `Active subscription required to use ${featureLabel || featureKey}.`,
      );
    }

    if (
      sub.status !== SubscriptionStatus.ACTIVE &&
      sub.status !== SubscriptionStatus.TRIAL
    ) {
      throw new BillingException(
        `Active subscription required to use ${featureLabel || featureKey}. Please renew your plan.`,
      );
    }

    const effectiveFeatures =
      ((sub as any).effectiveFeatures as Record<string, boolean>) || {};
    if (effectiveFeatures[featureKey] !== true) {
      throw new BillingException(
        `${featureLabel || featureKey} is not available on your current plan. Please upgrade.`,
      );
    }
  }

  /**
   * Refuses when the plan's tickets for that day are used up. A booking counts
   * on the day it is for. "more" are tickets about to be made with this one.
   */
  async checkTickets(
    tenantId: string,
    timezone?: string | null,
    day: Date | null = null,
    more = 0,
    /** A customer hears that we are full, not which plan we are on. */
    askedBy: 'team' | 'customer' = 'team',
  ): Promise<void> {
    const tz = timezone || 'UTC';
    const start = startOfDay(toZonedTime(day ?? new Date(), tz));
    const used = await this.prisma.visit.count({
      where: ticketsBetween(
        tenantId,
        fromZonedTime(start, tz),
        fromZonedTime(addDays(start, 1), tz),
      ),
    });
    try {
      await this.checkLimit(tenantId, 'visits', used + more);
    } catch (err) {
      if (askedBy === 'team' || !(err instanceof BillingException)) throw err;
      throw new BadRequestException(
        'We cannot take more visits for this day. Please ask our team.',
      );
    }
  }

  async checkLimit(
    tenantId: string,
    resource:
      | 'services'
      | 'locations'
      | 'visits'
      | 'queues'
      | 'staff'
      | 'members'
      | 'stages'
      | 'journeyStages',
    currentCount: number,
  ): Promise<void> {
    const sub = await this.getSubscription(tenantId);
    if (!sub || !sub.plan) return;

    if (
      sub.status !== SubscriptionStatus.ACTIVE &&
      sub.status !== SubscriptionStatus.TRIAL
    ) {
      throw new BillingException(
        'Active subscription required to add resources',
      );
    }

    const limitsStr = sub.plan.limits;
    const parsedLimits =
      typeof limitsStr === 'string' ? JSON.parse(limitsStr) : limitsStr || {};

    // Enterprise override: custom limits stored in subscription metadata
    // take ABSOLUTE PRIORITY over plan-level limits.
    const subMeta = (sub.metadata as any) || {};
    const customLimits = subMeta.customLimits || {};

    if (resource === 'services') {
      const maxServices =
        customLimits.maxServices ??
        parsedLimits?.maxServices ??
        parsedLimits?.maxQueues;
      if (
        maxServices !== undefined &&
        maxServices !== null &&
        maxServices > 0
      ) {
        if (currentCount >= maxServices) {
          throw new BillingException(
            `Your plan has room for ${maxServices} services. Choose a bigger plan to add more.`,
          );
        }
      }
    }

    if (resource === 'locations') {
      const maxLocations =
        customLimits.maxLocations ?? parsedLimits?.maxLocations;
      if (
        maxLocations !== undefined &&
        maxLocations !== null &&
        maxLocations > 0
      ) {
        if (currentCount >= maxLocations) {
          throw new BillingException(
            `Your plan has room for ${maxLocations} ${maxLocations === 1 ? 'branch' : 'branches'}. Choose a bigger plan to add more.`,
          );
        }
      }
    }

    if (resource === 'queues') {
      const maxQueues =
        customLimits.maxQueues ??
        sub.plan.maxQueues ??
        parsedLimits?.maxQueues ??
        parsedLimits?.maxServices;
      if (maxQueues !== undefined && maxQueues !== null && maxQueues > 0) {
        if (currentCount >= maxQueues) {
          throw new BillingException(
            `Your plan has room for ${maxQueues} lines. Choose a bigger plan to add more.`,
          );
        }
      }
    }

    if (resource === 'visits') {
      const isTrial =
        sub.status === SubscriptionStatus.TRIAL || sub.plan.type === 'TRIAL';

      if (isTrial) {
        const dailyCap = Number(
          customLimits.dailyTicketCap ??
            customLimits.maxTokens ??
            customLimits.maxVisits ??
            parsedLimits?.dailyTicketCap ??
            parsedLimits?.maxTokens ??
            50,
        );
        if (dailyCap > 0 && currentCount >= dailyCap) {
          throw new BillingException(
            `All ${dailyCap} tickets of your free trial are used up for that day. Choose a plan to take more customers.`,
          );
        }

        const totalCap =
          customLimits.trialTotalCap !== undefined
            ? customLimits.trialTotalCap
            : parsedLimits?.trialTotalCap !== undefined
              ? parsedLimits.trialTotalCap
              : 700;
        if (totalCap !== null && Number(totalCap) > 0) {
          const trialStart =
            sub.trialStartDate ||
            sub.currentPeriodStart ||
            new Date(Date.now() - 14 * 86400 * 1000);
          const totalTrialVisits = await this.prisma.visit.count({
            where: { tenantId, createdAt: { gte: trialStart } },
          });
          if (totalTrialVisits >= Number(totalCap)) {
            throw new BillingException(
              `All ${totalCap} tickets of your free trial are used up. Choose a plan to take more customers.`,
            );
          }
        }
        return;
      }

      const maxDailyTickets =
        customLimits.dailyTicketCap ??
        customLimits.maxTokens ??
        customLimits.maxVisits ??
        parsedLimits?.dailyTicketCap ??
        parsedLimits?.maxTokens ??
        parsedLimits?.maxVisits ??
        sub.plan.maxVisits;

      if (
        maxDailyTickets !== undefined &&
        maxDailyTickets !== null &&
        maxDailyTickets > 0
      ) {
        if (currentCount >= maxDailyTickets) {
          throw new BillingException(
            `All ${maxDailyTickets.toLocaleString('en-US')} tickets of your plan are used up for that day. Choose a bigger plan to take more customers.`,
          );
        }
      }
    }

    if (resource === 'stages' || resource === 'journeyStages') {
      const maxStages =
        customLimits.maxJourneyStages ?? parsedLimits?.maxJourneyStages;
      if (maxStages !== undefined && maxStages !== null && maxStages > 0) {
        if (currentCount >= maxStages) {
          throw new BillingException(
            `Your plan has room for ${maxStages} stages per visit. The Growth, Plus and Enterprise plans have no limit.`,
          );
        }
      }
    }

    if (resource === 'staff' || resource === 'members') {
      const maxStaff =
        customLimits.maxStaff ??
        customLimits.maxMembers ??
        parsedLimits?.maxStaff ??
        parsedLimits?.maxMembers;
      if (maxStaff !== undefined && maxStaff !== null && maxStaff > 0) {
        if (currentCount >= maxStaff) {
          throw new BillingException(
            `Your plan has room for ${maxStaff} team members. Choose a bigger plan to add more.`,
          );
        }
      }
    }
  }

  /**
   * Asks for a cheaper plan. Nothing changes until the period already paid for
   * is over; from then on the cheaper price is charged.
   */
  async downgradeSubscription(
    tenantId: string,
    dto: DowngradeSubscriptionDto,
  ): Promise<Subscription> {
    const sub = await this.paidSubscription(tenantId);
    if (sub.cancelAtPeriodEnd) {
      throw new BillingException(
        'Your plan is set to end. Keep it first, then switch to a cheaper plan.',
      );
    }
    if (scheduledChangeOf(sub.metadata)) {
      throw new BillingException(
        'A plan change is already booked. Undo it first to pick another plan.',
      );
    }
    const target = await this.prisma.plan.findUnique({
      where: { id: dto.planId },
    });
    if (!target || !target.active || target.type === 'TRIAL') {
      throw new BillingException('That plan is not available');
    }

    const interval = normalizeInterval(sub.billingInterval) ?? 'monthly';
    const currency = await this.billedCurrency(sub);
    // Both throw when the plan has no price, so a free plan never qualifies.
    const [currentPrice, targetPrice] = await Promise.all([
      resolvePlanAmountMinor(this.prisma, sub.plan, interval, currency),
      resolvePlanAmountMinor(this.prisma, target, interval, currency),
    ]);
    if (targetPrice >= currentPrice) {
      throw new BillingException(
        'That plan does not cost less. Choose it from the plan list and pay to switch.',
      );
    }

    const scheduled = await this.gateway.schedulePrice(
      sub.metadata,
      target,
      interval,
      currency,
      targetPrice,
    );
    const change: ScheduledPlanChange = {
      planId: target.id,
      planName: target.name,
      fromPlanId: sub.planId,
      fromPlanName: sub.plan.name,
      effectiveAt: (
        scheduled.effectiveAt ?? sub.currentPeriodEnd
      ).toISOString(),
      requestedAt: new Date().toISOString(),
      ...(scheduled.previousPriceId
        ? { previousPriceId: scheduled.previousPriceId }
        : {}),
    };
    const updated = await this.prisma.subscription.update({
      where: { tenantId },
      data: {
        metadata: asJson({
          ...(await this.currentMeta(tenantId)),
          scheduledPlanChange: change,
        }),
      },
      include: { plan: true },
    });
    this.logger.log(
      `Workspace ${tenantId} moves to plan ${target.id} on ${change.effectiveAt}`,
    );
    return updated;
  }

  /** Drops a booked downgrade: the workspace stays on the plan it has. */
  async keepCurrentPlan(tenantId: string): Promise<Subscription> {
    const sub = await this.paidSubscription(tenantId);
    const change = scheduledChangeOf(sub.metadata);
    if (!change) {
      throw new BillingException('There is no plan change to undo');
    }
    await this.gateway.undoPrice(sub.metadata, change);
    const meta = await this.currentMeta(tenantId);
    delete meta.scheduledPlanChange;
    return this.prisma.subscription.update({
      where: { tenantId },
      data: { metadata: asJson(meta) },
      include: { plan: true },
    });
  }

  async cancelSubscription(
    tenantId: string,
    dto: CancelSubscriptionDto,
  ): Promise<Subscription> {
    const subscription = await this.getSubscription(tenantId);
    if (!subscription) {
      throw new NotFoundException('No subscription found for workspace');
    }
    if (
      subscription.status === SubscriptionStatus.CANCELLED ||
      subscription.status === SubscriptionStatus.EXPIRED
    ) {
      throw new BillingException('This plan has already ended');
    }

    const now = new Date();
    // Only a paid, running period can be kept until its end.
    const isImmediate =
      dto.immediate || subscription.status !== SubscriptionStatus.ACTIVE;

    // The card processor goes first. If it refuses, this throws and nothing
    // is saved, so nobody is told "cancelled" while still being charged.
    if (isImmediate) await this.gateway.cancelNow(subscription.metadata);
    else await this.gateway.cancelAtPeriodEnd(subscription.metadata);

    const metadata: SubscriptionMeta = {
      ...(await this.currentMeta(tenantId)),
      cancellationReason: dto.reason,
      cancelledAt: now.toISOString(),
      effectiveDate: (isImmediate
        ? now
        : subscription.currentPeriodEnd
      ).toISOString(),
    };

    const updated = await this.prisma.subscription.update({
      where: { tenantId },
      data: {
        cancellationDate: now,
        metadata: asJson(metadata),
        ...(isImmediate
          ? {
              status: SubscriptionStatus.CANCELLED,
              endedAt: now,
              nextBillingDate: null,
            }
          : { cancelAtPeriodEnd: true }),
      },
      include: { plan: true },
    });

    this.logger.log(
      `Subscription cancelled for workspace ${tenantId}, immediate=${isImmediate}`,
    );
    // The end of a cancellation asked for earlier was already announced then.
    if (!subscription.cancelAtPeriodEnd && !dto.quiet) {
      await this.emailOwner(tenantId, 'cancellation', (to) =>
        this.emailService.sendSubscriptionCancelledEmail(
          to,
          updated.plan.name,
          { until: isImmediate ? null : subscription.currentPeriodEnd },
        ),
      );
    }
    return updated;
  }

  /** Undoes a cancellation that has not taken effect. Never adds time. */
  async resumeSubscription(tenantId: string): Promise<Subscription> {
    const sub = await this.paidSubscription(tenantId);
    if (!sub.cancelAtPeriodEnd) {
      throw new BillingException('Your plan is not set to end');
    }
    await this.gateway.undoCancel(sub.metadata);
    const meta = await this.currentMeta(tenantId);
    for (const key of [
      'cancelAtPeriodEnd',
      'cancellationReason',
      'cancelledAt',
      'effectiveDate',
    ]) {
      delete meta[key];
    }
    const updated = await this.prisma.subscription.update({
      where: { tenantId },
      data: {
        cancelAtPeriodEnd: false,
        cancellationDate: null,
        metadata: asJson({ ...meta, resumedAt: new Date().toISOString() }),
      },
      include: { plan: true },
    });
    this.logger.log(`Subscription resumed for workspace ${tenantId}`);
    return updated;
  }

  /** The workspace's subscription, only while a paid period is running. */
  private async paidSubscription(tenantId: string) {
    const sub = await this.prisma.subscription.findUnique({
      where: { tenantId },
      include: { plan: true },
    });
    if (!sub)
      throw new NotFoundException('No subscription found for workspace');
    if (
      sub.status !== SubscriptionStatus.ACTIVE ||
      sub.currentPeriodEnd <= new Date() ||
      sub.plan.price <= 0 ||
      isComplimentaryGrant(sub.metadata)
    ) {
      throw new BillingException(
        'This needs a paid plan that is still running. Choose a plan and pay to continue.',
      );
    }
    return sub;
  }

  /**
   * Metadata as it is now. Provider calls take a moment, and a payment webhook
   * may have written to it meanwhile; saving the earlier copy would undo that.
   */
  private async currentMeta(tenantId: string): Promise<SubscriptionMeta> {
    const row = await this.prisma.subscription.findUnique({
      where: { tenantId },
      select: { metadata: true },
    });
    return metaOf(row?.metadata);
  }

  /** The currency this workspace pays in. */
  private async billedCurrency(sub: {
    tenantId: string;
    metadata: unknown;
    plan: { currency: string };
  }): Promise<string> {
    const known = stringOf(metaOf(sub.metadata).currency);
    if (known) return known;
    const last = await this.prisma.transaction.findFirst({
      where: { tenantId: sub.tenantId, status: 'COMPLETE' },
      orderBy: { createdAt: 'desc' },
      select: { currency: true },
    });
    return last?.currency ?? sub.plan.currency;
  }

  private async emailOwner(
    tenantId: string,
    what: string,
    send: (to: string) => Promise<unknown>,
  ): Promise<void> {
    try {
      const owner = await this.prisma.user.findFirst({
        where: { tenantId, role: { in: ['OWNER', 'ADMIN'] } },
        select: { email: true },
      });
      if (owner?.email) await send(owner.email);
    } catch (e) {
      this.logger.error(`Failed to send ${what} email for ${tenantId}`, e);
    }
  }

  /** Moves everyone whose booked downgrade is due. Run by the hourly job. */
  async applyDuePlanChanges(now = new Date()): Promise<number> {
    const booked = await this.prisma.subscription.findMany({
      where: {
        status: { in: ['ACTIVE', 'PAST_DUE'] },
        cancelAtPeriodEnd: false,
        // Matches only rows where the key exists and is text.
        metadata: {
          path: ['scheduledPlanChange', 'planId'],
          string_contains: '',
        },
      },
    });
    let applied = 0;
    for (const sub of booked) {
      try {
        const change = await applyDuePlanChange(this.prisma, sub, now);
        if (!change) continue;
        applied++;
        const preview = await this.getDowngradePreview(
          sub.tenantId,
          change.planId,
        );
        await rebalanceQuota(this.prisma, sub.tenantId);
        const frozen = (['queues', 'locations', 'services'] as const)
          .filter((k) => preview[k].excess > 0)
          .map((k) => `${preview[k].excess} ${k}`);
        await this.emailOwner(sub.tenantId, 'downgrade', (to) =>
          this.emailService.sendPlanDowngradedEmail(
            to,
            change.fromPlanName,
            change.planName,
            frozen,
          ),
        );
      } catch (e) {
        this.logger.error(`Plan change failed for ${sub.tenantId}`, e);
      }
    }
    return applied;
  }

  /** The trial an owner starts: one per workspace, only on a trial plan. */
  async startOwnerTrial(tenantId: string, planId: string) {
    const plan = await this.prisma.plan.findUnique({ where: { id: planId } });
    if (!plan || !plan.active) {
      throw new BillingException('That plan is not available');
    }
    if (plan.type !== 'TRIAL' && plan.trialDays <= 0) {
      throw new BillingException(`${plan.name} has no free trial`);
    }
    return this.startFreeTrial(tenantId, planId);
  }

  async startFreeTrial(
    tenantId: string,
    planId: string,
    trialDays?: number,
  ): Promise<Subscription & { plan: Plan }> {
    const plan = await this.prisma.plan.findUnique({
      where: { id: planId },
    });
    if (!plan) {
      throw new NotFoundException(`Plan with id ${planId} not found`);
    }

    const planCap = Math.min(Math.max(1, Number(plan.trialDays || 14)), 30);
    const actualTrialDays =
      trialDays !== undefined
        ? Math.min(Math.max(1, Number(trialDays)), planCap)
        : planCap;

    const existing = await this.prisma.subscription.findUnique({
      where: { tenantId },
    });

    if (existing) {
      if (
        existing.status !== SubscriptionStatus.EXPIRED &&
        existing.status !== SubscriptionStatus.CANCELLED
      ) {
        throw new BillingException(
          'Workspace already has an active subscription',
        );
      }
      throw new BillingException(
        'Trial has already been used for this workspace. Please select a paid plan.',
      );
    }

    const now = new Date();
    const trialEndDate = new Date(
      now.getTime() + actualTrialDays * 24 * 60 * 60 * 1000,
    );

    const subscription = await this.prisma.subscription.create({
      data: {
        tenantId,
        planId,
        status: SubscriptionStatus.TRIAL,
        billingInterval: plan.billingInterval || 'monthly',
        trialStartDate: now,
        trialEndDate,
        currentPeriodStart: now,
        currentPeriodEnd: trialEndDate,
      },
      include: { plan: true },
    });

    this.logger.log(
      `Free trial started for workspace ${tenantId}, plan ${planId}, ${actualTrialDays} days`,
    );

    try {
      const workspaceOwner = await this.prisma.user.findFirst({
        where: { tenantId, role: 'OWNER' },
        select: { email: true },
      });
      if (workspaceOwner?.email) {
        await this.emailService.sendTrialStartedEmail(
          workspaceOwner.email,
          plan.name,
          actualTrialDays,
        );
      }
    } catch (e) {
      this.logger.error(
        `Failed to send trial started email for ${tenantId}`,
        e,
      );
    }

    return subscription;
  }

  async expireTrial(tenantId: string): Promise<Subscription | null> {
    const subscription = await this.prisma.subscription.findUnique({
      where: { tenantId },
      include: { plan: true },
    });

    if (!subscription || subscription.status !== SubscriptionStatus.TRIAL) {
      return null;
    }

    const now = new Date();
    const effectiveEndDate =
      subscription.trialEndDate || subscription.currentPeriodEnd;
    if (!effectiveEndDate || effectiveEndDate > now) {
      return null;
    }

    const plan = subscription.plan;

    const updated = await this.prisma.subscription.update({
      where: { tenantId },
      data: {
        status: SubscriptionStatus.EXPIRED,
        endedAt: now,
        nextBillingDate: null,
      },
      include: { plan: true },
    });

    this.logger.log(`Trial expired for workspace ${tenantId}`);

    try {
      const workspaceOwner = await this.prisma.user.findFirst({
        where: { tenantId, role: { in: ['OWNER', 'ADMIN', 'SUPER_ADMIN'] } },
        select: { email: true },
      });
      if (workspaceOwner?.email && plan?.name) {
        await this.emailService.sendPlanExpiredEmail(
          workspaceOwner.email,
          plan.name,
        );
      }
    } catch (e) {
      this.logger.error(
        `Failed to send trial expired email for workspace ${tenantId}`,
        e,
      );
    }

    return updated;
  }

  async getSubscriptionHistory(
    tenantId: string,
    offset = 0,
    limit = 50,
  ): Promise<Subscription[]> {
    return this.prisma.subscription.findMany({
      where: { tenantId },
      skip: offset,
      take: limit,
      orderBy: { createdAt: 'desc' },
      include: { plan: true },
    });
  }

  async getDowngradePreview(tenantId: string, targetPlanId: string) {
    const plan = await this.prisma.plan.findUnique({
      where: { id: targetPlanId },
    });
    if (!plan) throw new NotFoundException('Plan not found');

    const sub = await this.prisma.subscription.findUnique({
      where: { tenantId },
      select: { metadata: true },
    });
    const { maxLocations, maxServices, maxQueues } = freezeLimits(
      plan,
      sub?.metadata,
    );

    const queues = await this.prisma.queue.findMany({
      where: { tenantId },
      orderBy: { createdAt: 'asc' },
      select: { id: true, name: true, createdAt: true },
    });
    const locations = await this.prisma.location.findMany({
      where: { tenantId },
      orderBy: { createdAt: 'asc' },
      select: { id: true, name: true, createdAt: true },
    });
    const services = await this.prisma.service.findMany({
      where: {
        tenantId,
        isArchived: false,
        name: { not: 'Archived Services' },
      },
      orderBy: { createdAt: 'asc' },
      select: { id: true, name: true, createdAt: true },
    });

    const lExcess = Math.max(0, locations.length - maxLocations);
    const sExcess = Math.max(0, services.length - maxServices);
    const qExcess = Math.max(0, queues.length - maxQueues);

    return {
      queues: {
        current: queues.length,
        newLimit: maxQueues,
        excess: qExcess,
        protected: queues.slice(0, queues.length - qExcess),
        willFreeze: queues.slice(queues.length - qExcess),
      },
      locations: {
        current: locations.length,
        newLimit: maxLocations,
        excess: lExcess,
        protected: locations.slice(0, locations.length - lExcess),
        willFreeze: locations.slice(locations.length - lExcess),
      },
      services: {
        current: services.length,
        newLimit: maxServices,
        excess: sExcess,
        protected: services.slice(0, services.length - sExcess),
        willFreeze: services.slice(services.length - sExcess),
      },
    };
  }
}
