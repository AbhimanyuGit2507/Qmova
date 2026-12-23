import { randomInt } from 'node:crypto';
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
import { computeOnlinePaymentEligibility } from './online-payment-eligibility';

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
      menuTotal?: number;
      accompanyingGuests?: number;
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

    // Check if online Stripe or Paystack payment is strictly enforced above minimum gateway amount
    const eligibility = computeOnlinePaymentEligibility({
      paymentAccount: tenant.paymentAccount,
      service,
      serviceFlow: service.serviceFlow,
      accompanyingGuests: body.accompanyingGuests,
      menuTotalCents: body.menuTotal,
      payAtCounter: body.payAtCounter,
    });

    // Respect tenant OTP settings cleanly
    const custExp =
      (tenant.customerExperience as Record<string, any> | null) || {};
    const otpRequired =
      tenant.selfServeOtpEnabled !== false &&
      custExp?.otp?.requiredOnBooking !== false;
    if (!otpRequired) {
      return {
        bypassOtp: true,
        reason: 'OTP verification disabled in workspace settings',
      };
    }

    // Only bypass OTP for online payment when online payment meets gateway minimum
    // AND counter-pay fallback is not allowed (strict online-only flow).
    if (eligibility.isOnlineBooking && !eligibility.allowsCounterFallback) {
      return {
        bypassOtp: true,
        reason: 'Online payment required (OTP bypassed)',
      };
    }

    const configuredChannels: string[] = Array.isArray(custExp?.otp?.channels)
      ? custExp.otp.channels
      : ['whatsapp', 'email'];
    const canWhatsApp = Boolean(
      tenant.whatsappConnected &&
      cleanPhone &&
      configuredChannels.includes('whatsapp'),
    );
    const useEmail =
      Boolean(cleanEmail) &&
      configuredChannels.includes('email') &&
      (body.preferredChannel === 'email' || !canWhatsApp);

    if (!canWhatsApp && !useEmail) {
      return { bypassOtp: true, reason: 'No active OTP channel configured' };
    }

    // Generate 6-digit OTP and scope key to tenant
    const otpCode = randomInt(100000, 1000000).toString();
    const targetIdentifier = useEmail ? cleanEmail! : cleanPhone!;
    const rlKey = `otp:rl:${tenant.id}:${targetIdentifier}`;
    try {
      const reqCount = await this.redisService.client.incr(rlKey);
      if (reqCount === 1) await this.redisService.client.expire(rlKey, 600);
      if (reqCount > 5) {
        throw new HttpException(
          'Too many verification codes requested. Please wait a few minutes and try again.',
          HttpStatus.TOO_MANY_REQUESTS,
        );
      }
    } catch (e) {
      if (e instanceof HttpException) throw e;
    }

    const redisKey = `otp:booking:${tenant.id}:${targetIdentifier}`;

    // Store in Redis with 5 minutes TTL (and clean attempt counter)
    await Promise.all([
      this.redisService.client.set(redisKey, otpCode, 'EX', 300),
      this.redisService.client.del(`${redisKey}:fails`),
    ]);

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

    // Check custom branding & white-labeling
    const sub = Array.isArray(tenant.subscriptions)
      ? tenant.subscriptions[0]
      : (tenant.subscriptions as any);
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
    const isWhiteLabeled =
      planFeatures.whiteLabeling === true || hasCustomBranding;
    const watermark = hasCustomBranding ? '' : '\n\nPowered by Qmova';
    const senderBrand = isWhiteLabeled ? tenant.name : 'Qmova';
    const originHost =
      (tenant as any).customPortalDomainVerified &&
      (tenant as any).customPortalDomain
        ? String((tenant as any).customPortalDomain)
            .replace(/^https?:\/\//i, '')
            .split('/')[0]
        : (tenant as any).subdomain
          ? `${(tenant as any).subdomain}.${process.env.DOMAIN_BASE || 'qmova.yqbuddy.com'}`
          : '';
    const webOtpLine = originHost ? `\n\n@${originHost} #${otpCode}` : '';

    // Send OTP via WhatsApp (origin-bound when domain known, no trailing text after @domain #code)
    const message = originHost
      ? `Your ${senderBrand} verification code is ${otpCode}. It expires in 5 minutes.${watermark}${webOtpLine}`
      : `Your ${senderBrand} verification code is ${otpCode}. It expires in 5 minutes.${watermark}`;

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
