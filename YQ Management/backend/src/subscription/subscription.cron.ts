import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { Cron, CronExpression } from '@nestjs/schedule';
import { SingleInstance } from '../common/cron/single-instance.decorator';
import { PrismaService } from '../prisma/prisma.service';
import { SubscriptionService } from '../subscription/subscription.service';
import { CommunicationService } from '../communication/communication.service';
import { CommunicationEvent } from '../communication/events/communication-events.enum';
import { EmailService } from '../email/email.service';
import { graceEndsAt } from '../payments/dunning';
import {
  metaOf,
  providerSubscriptionsOf,
  renewsAutomatically,
  stringOf,
} from './subscription-lifecycle';
import { SubscriptionProviderGateway } from './subscription-provider.gateway';

const DAY_MS = 86_400_000;

@Injectable()
export class SubscriptionCron implements OnModuleInit {
  private readonly logger = new Logger(SubscriptionCron.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly subscriptionService: SubscriptionService,
    private readonly communicationService: CommunicationService,
    private readonly emailService: EmailService,
    private readonly gateway: SubscriptionProviderGateway,
  ) {}

  onModuleInit() {
    // Run asynchronously after app.listen() so startup & /health/ready are never blocked.
    setTimeout(() => {
      this.logger.log('Checking for expired trials after startup...');
      this.expireTrials().catch((e) =>
        this.logger.error('Startup trial expiration check failed', e),
      );
    }, 5000).unref();
  }

  @Cron(CronExpression.EVERY_HOUR)
  @SingleInstance('SubscriptionCron.expireTrials', 3500)
  async expireTrials() {
    this.logger.log('Running trial expiration cron');
    const now = new Date();
    const expired = await this.prisma.subscription.findMany({
      where: {
        status: 'TRIAL',
        OR: [
          { trialEndDate: { lte: now } },
          { AND: [{ trialEndDate: null }, { currentPeriodEnd: { lte: now } }] },
        ],
      },
      include: { tenant: { select: { id: true, name: true } } },
    });

    await Promise.allSettled(
      expired.map(async (sub) => {
        if (!sub.tenantId) return;
        try {
          await this.subscriptionService.expireTrial(sub.tenantId);
          this.logger.log(`Expired trial for workspace ${sub.tenantId}`);
        } catch (e) {
          this.logger.error(
            `Failed to expire trial for workspace ${sub.tenantId}`,
            e,
          );
        }
      }),
    );
  }

  /** Starts booked downgrades that are due and stops replaced cards. */
  @Cron(CronExpression.EVERY_HOUR)
  @SingleInstance('SubscriptionCron.applyChanges', 3500)
  async applyChanges() {
    const moved = await this.subscriptionService.applyDuePlanChanges();
    if (moved > 0) this.logger.log(`Applied ${moved} booked plan change(s)`);
  }

  @Cron(CronExpression.EVERY_5_MINUTES)
  @SingleInstance('SubscriptionCron.stopReplacedCards', 280)
  async stopReplacedCards() {
    await this.gateway.stopReplaced();
  }

  @Cron(CronExpression.EVERY_DAY_AT_MIDNIGHT)
  @SingleInstance('SubscriptionCron.sendTrialReminders', 3600)
  async sendTrialReminders() {
    this.logger.log('Running trial reminder cron');
    const targets = [7, 3, 1];

    for (const days of targets) {
      const targetDateStart = new Date();
      targetDateStart.setDate(targetDateStart.getDate() + days);
      targetDateStart.setHours(0, 0, 0, 0);

      const targetDateEnd = new Date(targetDateStart);
      targetDateEnd.setHours(23, 59, 59, 999);

      const upcoming = await this.prisma.subscription.findMany({
        where: {
          status: 'TRIAL',
          trialEndDate: {
            gte: targetDateStart,
            lte: targetDateEnd,
          },
        },
        include: {
          tenant: { select: { id: true, name: true } },
        },
      });

      await Promise.allSettled(
        upcoming.map(async (sub) => {
          if (!sub.tenantId) return;
          try {
            const workspaceOwner = await this.prisma.user.findFirst({
              where: { tenantId: sub.tenantId, role: 'OWNER' },
              select: { email: true },
            });

            const email = workspaceOwner?.email;
            if (!email) {
              this.logger.warn(
                `No billing recipient for workspace ${sub.tenantId}; reminder skipped`,
              );
              return;
            }

            await this.communicationService.publish(
              CommunicationEvent.BILLING_TRIAL_ENDING,
              {
                email,
                workspaceName: sub.tenant?.name || 'Your Workspace',
                daysRemaining: days,
                tenantId: sub.tenantId,
              },
            );

            this.logger.log(
              `Sent ${days}-day trial reminder for workspace ${sub.tenantId}`,
            );
          } catch (e) {
            this.logger.error(
              `Failed to send ${days}-day trial reminder for workspace ${sub.tenantId}`,
              e,
            );
          }
        }),
      );
    }
  }

  @Cron(CronExpression.EVERY_DAY_AT_MIDNIGHT)
  @SingleInstance('SubscriptionCron.sendRenewalReminders', 3600)
  async sendRenewalReminders() {
    this.logger.log('Running renewal reminder cron');

    // Find subscriptions expiring in exactly 7, 3, or 1 days
    const targets = [7, 3, 1];

    for (const days of targets) {
      const targetDateStart = new Date();
      targetDateStart.setDate(targetDateStart.getDate() + days);
      targetDateStart.setHours(0, 0, 0, 0);

      const targetDateEnd = new Date(targetDateStart);
      targetDateEnd.setHours(23, 59, 59, 999);

      const upcoming = await this.prisma.subscription.findMany({
        where: {
          status: 'ACTIVE',
          cancellationDate: null,
          nextBillingDate: {
            gte: targetDateStart,
            lte: targetDateEnd,
          },
        },
        include: {
          tenant: { select: { id: true, name: true } },
          plan: { select: { name: true } },
        },
      });

      await Promise.allSettled(
        upcoming.map(async (sub) => {
          if (!sub.tenantId) return;
          try {
            const workspaceOwner = await this.prisma.user.findFirst({
              where: { tenantId: sub.tenantId, role: 'OWNER' },
              select: { email: true },
            });
            const adminOwner = await this.prisma.user.findFirst({
              where: { tenantId: sub.tenantId, role: 'ADMIN' },
              select: { email: true },
            });

            const email = workspaceOwner?.email || adminOwner?.email;
            if (!email) {
              this.logger.warn(
                `No billing recipient for workspace ${sub.tenantId}; reminder skipped`,
              );
              return;
            }
            const planName = sub.plan?.name || 'Standard';

            this.emailService
              .sendPlanExpiringEmail(email, planName, days)
              .catch((e) => {
                this.logger.error(
                  `Failed to send ${days}-day renewal reminder email to ${email}`,
                  e,
                );
              });

            this.logger.log(
              `Sent ${days}-day renewal reminder for workspace ${sub.tenantId}`,
            );
          } catch (e) {
            this.logger.error(
              `Failed to send ${days}-day renewal reminder for workspace ${sub.tenantId}`,
              e,
            );
          }
        }),
      );
    }
  }

  @Cron(CronExpression.EVERY_DAY_AT_MIDNIGHT)
  @SingleInstance('SubscriptionCron.cancelExpiredSubscriptions', 3600)
  async cancelExpiredSubscriptions() {
    this.logger.log('Running expired subscription cancellation cron');
    // 1. Transition ACTIVE to PAST_DUE
    this.logger.log('Running expired subscription PAST_DUE transition cron');
    const recentlyExpired = await this.prisma.subscription.findMany({
      where: {
        status: 'ACTIVE',
        nextBillingDate: { lt: new Date() },
      },
      include: { tenant: { select: { id: true, name: true } } },
    });

    await Promise.allSettled(
      recentlyExpired.map(async (sub) => {
        if (!sub.tenantId) return;
        const subMeta = (sub.metadata as any) || {};
        if (subMeta.isLifetime) return; // Lifetime complimentary licenses never expire
        try {
          if (sub.cancelAtPeriodEnd) {
            await this.subscriptionService.cancelSubscription(sub.tenantId, {
              immediate: true,
              reason: 'Scheduled cancellation at period end',
            });
            this.logger.log(
              `Finalized scheduled cancellation for workspace ${sub.tenantId}`,
            );
            return;
          }
          // Stripe and Razorpay charge a little after the period ends and
          // report it by webhook, so give that a day before calling it late.
          if (
            providerSubscriptionsOf(subMeta).length > 0 &&
            sub.nextBillingDate &&
            sub.nextBillingDate.getTime() > Date.now() - DAY_MS
          ) {
            return;
          }
          await this.prisma.subscription.update({
            where: { id: sub.id },
            data: { status: 'PAST_DUE' },
          });
          this.logger.log(
            `Marked subscription PAST_DUE for workspace ${sub.tenantId}`,
          );
        } catch (e) {
          this.logger.error(
            `Failed to transition expired subscription for workspace ${sub.tenantId}`,
            e,
          );
        }
      }),
    );

    // 2. End PAST_DUE plans whose grace is over. The grace length comes from
    // the retry schedule, so a card is never cancelled between two retries.
    this.logger.log('Running PAST_DUE subscription cancellation cron');
    const now = new Date();
    const pastDue = await this.prisma.subscription.findMany({
      where: { status: 'PAST_DUE', nextBillingDate: { lt: now } },
      include: {
        tenant: { select: { id: true, name: true } },
        plan: { select: { name: true } },
      },
    });

    const pastDueExpired = pastDue.filter((sub) => {
      const dunning = metaOf(metaOf(sub.metadata).dunning);
      const nextAttempt = stringOf(dunning.nextAttemptAt);
      const ends = graceEndsAt({
        dueAt: sub.nextBillingDate ?? sub.currentPeriodEnd,
        renewsAutomatically: renewsAutomatically(sub.metadata),
        nextAttemptAt: nextAttempt ? new Date(nextAttempt) : undefined,
      });
      return ends <= now;
    });

    await Promise.allSettled(
      pastDueExpired.map(async (sub) => {
        if (!sub.tenantId) return;
        try {
          await this.subscriptionService.cancelSubscription(sub.tenantId, {
            immediate: true,
            reason: 'Subscription expired - payment grace period ended',
          });

          const workspaceOwner = await this.prisma.user.findFirst({
            where: { tenantId: sub.tenantId, role: 'OWNER' },
            select: { email: true },
          });

          if (workspaceOwner?.email) {
            const planName = sub.plan?.name || 'Standard';
            await this.communicationService.publish(
              CommunicationEvent.BILLING_TRIAL_ENDING,
              {
                email: workspaceOwner.email,
                workspaceName: sub.tenant?.name || 'Your Workspace',
                daysRemaining: 0,
                tenantId: sub.tenantId,
              },
            );

            this.emailService
              .sendPlanExpiredEmail(workspaceOwner.email, planName)
              .catch((e) => {
                this.logger.error(
                  `Failed to send plan expired email to ${workspaceOwner?.email}`,
                  e,
                );
              });
          }

          this.logger.log(
            `Cancelled expired subscription for workspace ${sub.tenantId}`,
          );
        } catch (e) {
          this.logger.error(
            `Failed to cancel expired subscription for workspace ${sub.tenantId}`,
            e,
          );
        }
      }),
    );
  }
}
