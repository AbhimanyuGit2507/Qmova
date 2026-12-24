import { systemEmail } from '../config/public-identity';
import {
  Injectable,
  Logger,
  OnModuleInit,
  BadRequestException,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import * as webpush from 'web-push';

export interface PushNotificationPayload {
  title: string;
  body: string;
  icon?: string;
  badge?: string;
  ticketUrl?: string;
  stageName?: string;
  ticketDisplayId?: string;
  data?: Record<string, any>;
}

@Injectable()
export class WebPushService implements OnModuleInit {
  private readonly logger = new Logger(WebPushService.name);
  private vapidPublicKey: string;
  private vapidPrivateKey: string;
  private vapidSubject: string;

  // Strict SSRF Allowlist: Only legitimate browser vendor push servers
  private readonly ALLOWED_PUSH_DOMAINS = [
    'android.googleapis.com',
    'fcm.googleapis.com',
    'push.apple.com',
    'updates.push.services.mozilla.com',
    'notify.windows.com',
  ];

  constructor(private readonly prisma: PrismaService) {
    this.vapidPublicKey = process.env.VAPID_PUBLIC_KEY || '';
    this.vapidPrivateKey = process.env.VAPID_PRIVATE_KEY || '';
    this.vapidSubject = process.env.VAPID_SUBJECT || `mailto:${systemEmail()}`;
  }

  onModuleInit() {
    if (!this.vapidPublicKey || !this.vapidPrivateKey) {
      this.logger.warn(
        'No VAPID keys found in environment. Generating ephemeral VAPID keys for Web Push...',
      );
      const keys = webpush.generateVAPIDKeys();
      this.vapidPublicKey = keys.publicKey;
      this.vapidPrivateKey = keys.privateKey;
      this.logger.log(`Ephemeral VAPID Public Key: ${this.vapidPublicKey}`);
    }

    try {
      webpush.setVapidDetails(
        this.vapidSubject,
        this.vapidPublicKey,
        this.vapidPrivateKey,
      );
      this.logger.log('✅ WebPushService initialized with VAPID configuration');
    } catch (err: any) {
      this.logger.error(`Failed to configure VAPID details: ${err.message}`);
    }
  }

  getVapidPublicKey(): string {
    return this.vapidPublicKey;
  }

  /**
   * SSRF Protection: Validates that subscription endpoint belongs to a known browser push vendor.
   */
  validateEndpointDomain(endpoint: string): boolean {
    try {
      const url = new URL(endpoint);
      if (url.protocol !== 'https:') return false;

      const hostname = url.hostname.toLowerCase();
      return this.ALLOWED_PUSH_DOMAINS.some(
        (domain) => hostname === domain || hostname.endsWith(`.${domain}`),
      );
    } catch {
      return false;
    }
  }

  /**
   * Save or update browser push subscription with SSRF check
   */
  async saveSubscription(
    tenantId: string,
    subscription: { endpoint: string; keys: { p256dh: string; auth: string } },
    ticketId?: string,
    customerPhone?: string,
    userAgent?: string,
  ) {
    if (
      !subscription ||
      !subscription.endpoint ||
      !subscription.keys?.p256dh ||
      !subscription.keys?.auth
    ) {
      throw new BadRequestException('Invalid subscription payload');
    }

    if (!this.validateEndpointDomain(subscription.endpoint)) {
      this.logger.warn(
        `Rejected untrusted push subscription endpoint (SSRF blocked): ${subscription.endpoint}`,
      );
      throw new BadRequestException(
        'Push endpoint domain is not in the trusted vendor allowlist',
      );
    }

    return this.prisma.pushSubscription.upsert({
      where: { endpoint: subscription.endpoint },
      update: {
        tenantId,
        ticketId: ticketId || null,
        customerPhone: customerPhone || null,
        p256dh: subscription.keys.p256dh,
        auth: subscription.keys.auth,
        userAgent: userAgent || null,
      },
      create: {
        tenantId,
        ticketId: ticketId || null,
        customerPhone: customerPhone || null,
        endpoint: subscription.endpoint,
        p256dh: subscription.keys.p256dh,
        auth: subscription.keys.auth,
        userAgent: userAgent || null,
      },
    });
  }

  /**
   * Remove subscription when user revokes permissions
   */
  async removeSubscription(endpoint: string) {
    try {
      await this.prisma.pushSubscription.delete({
        where: { endpoint },
      });
      this.logger.log(
        `Unregistered push subscription: ${endpoint.slice(0, 45)}...`,
      );
    } catch {
      // Ignore if record already deleted
    }
  }

  /**
   * Send push notification to all subscriptions active for a ticket
   */
  async sendPushToTicket(
    tenantId: string,
    ticketId: string,
    payload: PushNotificationPayload,
  ) {
    const subs = await this.prisma.pushSubscription.findMany({
      where: { tenantId, ticketId },
    });

    if (!subs.length) {
      return { sent: 0, failed: 0, reason: 'NO_SUBSCRIPTION' };
    }

    const payloadString = JSON.stringify(payload);
    let sentCount = 0;
    let failedCount = 0;

    await Promise.all(
      subs.map(async (sub) => {
        try {
          await webpush.sendNotification(
            {
              endpoint: sub.endpoint,
              keys: { p256dh: sub.p256dh, auth: sub.auth },
            },
            payloadString,
            { TTL: 60 },
          );
          sentCount++;
        } catch (err: any) {
          failedCount++;
          // Auto-Pruning: Purge dead subscriptions (404 Not Found or 410 Gone)
          if (err.statusCode === 404 || err.statusCode === 410) {
            this.logger.warn(
              `Auto-pruning dead push subscription (HTTP ${err.statusCode}): ${sub.id}`,
            );
            await this.removeSubscription(sub.endpoint).catch(() => {});
          } else {
            this.logger.error(
              `Failed to send web push to ${sub.id}: ${err.message}`,
            );
          }
        }
      }),
    );

    return { sent: sentCount, failed: failedCount };
  }
}
