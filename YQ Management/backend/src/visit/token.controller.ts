import {
  Controller,
  Post,
  Body,
  HttpException,
  HttpStatus,
  Logger,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { RedisService } from '../redis/redis.service';
import { WhatsappService } from '../whatsapp/whatsapp.service';
import { MultiTenantEmailService } from '../email/multi-tenant-email.service';

@Controller('token')
export class TokenController {
  private readonly logger = new Logger(TokenController.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly redisService: RedisService,
    private readonly whatsappService: WhatsappService,
    private readonly emailService: MultiTenantEmailService,
  ) {}

  @Post('request-otp')
  async requestOtp(
    @Body()
    body: {
      phone?: string;
      email?: string;
      serviceId: string;
      payAtCounter?: boolean;
      preferredChannel?: 'whatsapp' | 'email';
    },
  ) {
    const cleanPhone = body.phone?.trim();
    const cleanEmail = body.email?.trim().toLowerCase();
    if ((!cleanPhone && !cleanEmail) || !body.serviceId) {
      throw new HttpException(
        'Missing phone/email or serviceId',
        HttpStatus.BAD_REQUEST,
      );
    }

    const service = await this.prisma.service.findUnique({
      where: { id: body.serviceId },
      include: {
        serviceFlow: true,
        tenant: {
          include: {
            paymentAccount: true,
            subscriptions: {
              where: { status: { in: ['ACTIVE', 'TRIAL', 'PAST_DUE'] } },
              include: { plan: true },
            },
          },
        },
      },
    });

    if (!service || !service.tenant) {
      throw new HttpException('Service not found', HttpStatus.NOT_FOUND);
    }

    const tenant = service.tenant;

    // Check if online Stripe payment is enabled and required for this service
    const stripeActive = Boolean(
      tenant.paymentAccount?.chargesEnabled &&
      tenant.paymentAccount?.connectedAccountId,
    );
    const flow = service.serviceFlow;
    const isOnlinePaid = flow?.isActive
      ? (flow.paymentTiming === 'BOOKING' ||
          flow.paymentTiming === 'CHECKIN') &&
        (service.basePrice ?? 0) > 0 &&
        flow.checkinPayMode !== 'COUNTER_ONLY' &&
        stripeActive
      : (service.paymentMode === 'PREPAY' ||
          service.paymentMode === 'OPTIONAL_PREPAY' ||
          service.paymentMode === 'PAY_AT_SERVICE') &&
        (service.basePrice ?? 0) > 0 &&
        stripeActive;

    // If online Stripe payment applies and user is not explicitly paying at counter, bypass OTP
    if (isOnlinePaid && !body.payAtCounter) {
      return {
        bypassOtp: true,
        reason: 'Online payment required via Stripe (OTP bypassed)',
      };
    }

    const canWhatsApp = Boolean(
      tenant.whatsappConnected && tenant.whatsappInstanceId && cleanPhone,
    );
    const useEmail =
      Boolean(cleanEmail) &&
      (body.preferredChannel === 'email' || !canWhatsApp);

    if (!canWhatsApp && !useEmail) {
      return { bypassOtp: true, reason: 'No active OTP channel configured' };
    }

    // Generate 6-digit OTP
    const otpCode = Math.floor(100000 + Math.random() * 900000).toString();
    const targetIdentifier = useEmail ? cleanEmail! : cleanPhone!;
    const redisKey = `otp:booking:${targetIdentifier}`;

    // Store in Redis with 5 minutes TTL
    await this.redisService.client.set(redisKey, otpCode, 'EX', 300);

    if (useEmail && cleanEmail) {
      await this.emailService
        .sendVerificationOtpEmail({
          tenantId: tenant.id,
          to: cleanEmail,
          code: otpCode,
          tenantName: tenant.name,
          purpose: 'booking',
        })
        .catch((err) => {
          this.logger.error(`Error sending email OTP to ${cleanEmail}`, err);
        });

      return {
        success: true,
        channel: 'email',
        message: 'OTP sent to your email address',
      };
    }

    // Check custom branding
    const sub = tenant.subscriptions;
    let planFeatures: any = sub?.plan?.features || {};
    if (typeof planFeatures === 'string') {
      try {
        planFeatures = JSON.parse(planFeatures);
      } catch (e) {
        planFeatures = {};
      }
    }
    const hasCustomBranding =
      sub?.status === 'TRIAL' || planFeatures.customBranding === true;
    const watermark = hasCustomBranding ? '' : '\n\nPowered by Qmova';

    // Send OTP via WhatsApp
    const message = `Your Qmova verification code is ${otpCode}. It expires in 5 minutes.${watermark}`;

    // Send in background to avoid blocking
    this.whatsappService
      .sendToTenant(tenant.id, cleanPhone!, message)
      .then((res) => {
        if (!res.success) {
          this.logger.error(
            `Failed to send OTP to ${cleanPhone}: ${res.error}`,
          );
        }
      })
      .catch((err) => {
        this.logger.error(`Error sending OTP to ${cleanPhone}`, err);
      });

    return {
      success: true,
      channel: 'whatsapp',
      message: 'OTP sent via WhatsApp',
    };
  }
}
