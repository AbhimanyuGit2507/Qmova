import { BadRequestException, Injectable, Logger } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { RazorpayService } from '../payments/razorpay.service';
import { StripeSubscriptionService } from '../payments/stripe-subscription.service';
import {
  type ScheduledPlanChange,
  providerSubscriptionsOf,
} from './subscription-lifecycle';

/**
 * Tells the card processor about a change to a running subscription. Every
 * method throws when the processor did not accept it, and callers run it
 * before saving anything, so we never say "cancelled" while a card is still
 * being charged. Paystack and Ozow have nothing to tell: we start those
 * charges ourselves and the renewal job reads our own flags.
 */
@Injectable()
export class SubscriptionProviderGateway {
  private readonly logger = new Logger(SubscriptionProviderGateway.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly stripe: StripeSubscriptionService,
    private readonly razorpay: RazorpayService,
  ) {}

  async cancelAtPeriodEnd(metadata: unknown): Promise<void> {
    for (const ref of providerSubscriptionsOf(metadata)) {
      if (ref.provider === 'STRIPE')
        await this.stripe.cancelAtPeriodEnd(ref.id);
      else await this.razorpay.cancelSubscription(ref.id, true);
    }
  }

  async cancelNow(metadata: unknown): Promise<void> {
    for (const ref of providerSubscriptionsOf(metadata)) {
      await this.stop(ref.provider, ref.id);
    }
  }

  async undoCancel(metadata: unknown): Promise<void> {
    for (const ref of providerSubscriptionsOf(metadata)) {
      if (ref.provider === 'STRIPE') {
        await this.stripe.undoCancelAtPeriodEnd(ref.id);
      } else {
        throw new BadRequestException(
          'This card subscription cannot be restarted. Choose your plan again when the current period ends.',
        );
      }
    }
  }

  async schedulePrice(
    metadata: unknown,
    plan: { id: string; name: string },
    billingInterval: string,
    currency: string,
    amount: number,
  ): Promise<{ effectiveAt?: Date; previousPriceId?: string }> {
    const [ref] = providerSubscriptionsOf(metadata);
    if (!ref) return {};
    return ref.provider === 'STRIPE'
      ? this.stripe.changePriceAtRenewal(
          ref.id,
          plan,
          billingInterval,
          currency,
          amount,
        )
      : this.razorpay.changePriceAtRenewal(
          ref.id,
          plan,
          billingInterval,
          currency,
          amount,
        );
  }

  async undoPrice(
    metadata: unknown,
    change: ScheduledPlanChange,
  ): Promise<void> {
    const [ref] = providerSubscriptionsOf(metadata);
    if (!ref) return;
    if (ref.provider === 'RAZORPAY') {
      await this.razorpay.undoPriceChange(ref.id);
      return;
    }
    if (!change.previousPriceId) {
      throw new BadRequestException('The earlier price is not on record');
    }
    await this.stripe.restorePrice(ref.id, change.previousPriceId);
  }

  /**
   * Stops subscriptions that a newer payment replaced. Failures stay in the
   * table and are tried again on the next run.
   */
  async stopReplaced(): Promise<{ stopped: number; failed: number }> {
    const open = await this.prisma.providerCancellation.findMany({
      where: { completedAt: null },
      orderBy: { updatedAt: 'asc' },
      take: 100,
    });
    let stopped = 0;
    let failed = 0;
    for (const task of open) {
      try {
        await this.stop(task.provider, task.providerSubscriptionId);
        await this.prisma.providerCancellation.update({
          where: { id: task.id },
          data: {
            completedAt: new Date(),
            attempts: { increment: 1 },
            lastError: null,
          },
        });
        stopped++;
      } catch (e) {
        failed++;
        const message = e instanceof Error ? e.message : String(e);
        this.logger.error(
          `Could not stop ${task.provider} subscription ${task.providerSubscriptionId} (attempt ${task.attempts + 1}): ${message}`,
        );
        await this.prisma.providerCancellation.update({
          where: { id: task.id },
          data: {
            attempts: { increment: 1 },
            lastError: message.slice(0, 500),
          },
        });
      }
    }
    return { stopped, failed };
  }

  private async stop(provider: string, id: string): Promise<void> {
    if (provider === 'STRIPE') return this.stripe.cancelNow(id);
    if (provider === 'RAZORPAY') {
      return this.razorpay.cancelSubscription(id, false);
    }
    throw new Error(`Unknown payment provider ${provider}`);
  }
}
