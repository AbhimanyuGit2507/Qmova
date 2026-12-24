import { randomInt } from 'node:crypto';
import {
  Injectable,
  BadRequestException,
  NotFoundException,
  UnauthorizedException,
  Logger,
  Optional,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { NotificationsService } from '../notifications/notifications.service';
import { NotificationOrchestratorService } from '../notifications/notification-orchestrator.service';
import { MultiTenantEmailService } from '../email/multi-tenant-email.service';
import { calculateAdvancedEWT } from '../utils/ewt.util';
import { VisitStepService } from '../visit-step/visit-step.service';
import { RedisService } from '../redis/redis.service';
import { getPhoneVariants } from '../common/phone.util';
import { haversineKm, resolveTenantPortalBaseUrl } from '@yq/shared';
import { assertCheckInDay } from '../visit/check-in-day';
import { formatDistance } from '../common/distance';

@Injectable()
export class PublicCheckinService {
  private readonly logger = new Logger(PublicCheckinService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly notificationsService: NotificationsService,
    private readonly visitStepService: VisitStepService,
    private readonly emailService: MultiTenantEmailService,
    @Optional()
    private readonly notificationOrchestrator?: NotificationOrchestratorService,
    @Optional() private readonly redisService?: RedisService,
  ) {}

  async sendOtp(dto: {
    phone?: string;
    email?: string;
    tenantId: string;
    locationId?: string;
  }) {
    const cleanPhone = dto.phone?.trim();
    const cleanEmail = dto.email?.trim().toLowerCase();
    const identifier = cleanEmail || cleanPhone;
    const { tenantId, locationId } = dto;

    if (!identifier) {
      throw new BadRequestException('Please enter a phone number or email');
    }

    const tenant = await this.prisma.tenant.findUnique({
      where: { id: tenantId },
    });
    if (!tenant) throw new NotFoundException('Business not found');
    if (!tenant.selfServeModeEnabled) {
      throw new BadRequestException(
        'Self-serve check-in is not enabled for this location',
      );
    }

    if (!cleanEmail && !tenant.whatsappConnected) {
      throw new BadRequestException(
        'WhatsApp codes are not available here. Please use email instead.',
      );
    }

    const oneHourAgo = new Date(Date.now() - 60 * 60 * 1000);
    const recentOtps = await this.prisma.checkInOtp.count({
      where: { phone: identifier, tenantId, createdAt: { gte: oneHourAgo } },
    });
    if (recentOtps >= 3) {
      throw new BadRequestException(
        'Too many OTP requests. Please wait before trying again.',
      );
    }

    const code = randomInt(100000, 1000000).toString();
    const expiresAt = new Date(Date.now() + 6 * 60 * 1000);

    await this.prisma.checkInOtp.create({
      data: { phone: identifier, tenantId, locationId, code, expiresAt },
    });

    if (cleanEmail) {
      try {
        await this.emailService.sendVerificationOtpEmail({
          tenantId,
          to: cleanEmail,
          code,
          tenantName: tenant.name,
          purpose: 'checkin',
        });
      } catch (err: any) {
        this.logger.warn(
          `Email OTP delivery failed for ${cleanEmail}: ${err?.message}`,
        );
      }
      return {
        success: true,
        channel: 'email',
        message: 'OTP sent to your email address.',
      };
    }

    const message = `🔐 Your check-in code for *${tenant.name}* is: *${code}*\n\nThis code expires in 6 minutes.`;
    // Sent now, not queued: the customer is waiting and must hear of a failure.
    const sent = await this.notificationsService
      .executeWhatsAppMessage(cleanPhone!, message, tenantId)
      .catch(() => ({ success: false }));
    if (!sent?.success) {
      this.logger.warn(`WhatsApp OTP could not be sent to ${cleanPhone}`);
      throw new BadRequestException(
        'We could not send the code. Please use email instead.',
      );
    }

    return {
      success: true,
      channel: 'whatsapp',
      message: 'OTP sent to your WhatsApp number.',
    };
  }

  async verifyOtp(dto: {
    phone?: string;
    email?: string;
    tenantId: string;
    locationId?: string;
    code: string;
  }) {
    const cleanPhone = dto.phone?.trim();
    const cleanEmail = dto.email?.trim().toLowerCase();
    const identifier = cleanEmail || cleanPhone;
    const { tenantId, locationId, code } = dto;

    if (!identifier) {
      throw new BadRequestException('Please enter a phone number or email');
    }
    if (!code || typeof code !== 'string' || code.trim().length < 4) {
      throw new BadRequestException('Please enter a valid verification code.');
    }
    const cleanCode = code.trim();

    const failsKey = `checkin:otp:fails:${tenantId}:${identifier}`;
    if (this.redisService) {
      const fails = Number((await this.redisService.client.get(failsKey)) || 0);
      if (fails >= 5) {
        throw new UnauthorizedException(
          'Too many invalid OTP attempts. Please request a new code.',
        );
      }
    }

    const otp = await this.prisma.checkInOtp.findFirst({
      where: {
        phone: identifier,
        tenantId,
        code: cleanCode,
        verified: false,
        expiresAt: { gte: new Date() },
      },
      orderBy: { createdAt: 'desc' },
    });

    if (!otp) {
      if (this.redisService) {
        const nextFails = await this.redisService.client.incr(failsKey);
        if (nextFails === 1) {
          await this.redisService.client.expire(failsKey, 360);
        }
      }
      throw new UnauthorizedException(
        'Invalid or expired OTP. Please request a new one.',
      );
    }

    if (this.redisService) {
      await this.redisService.client.del(failsKey);
    }

    await this.prisma.checkInOtp.update({
      where: { id: otp.id },
      data: { verified: true },
    });

    const sessionToken = otp.id;

    let customerWhere: any;
    if (cleanEmail) {
      customerWhere = {
        email: { equals: cleanEmail, mode: 'insensitive' },
        tenantId,
      };
    } else {
      const { variants, digits } = getPhoneVariants(cleanPhone!);
      const phoneConds: any[] = [{ phone: { in: variants } }];
      if (digits.length >= 7) {
        phoneConds.push({ phone: { contains: digits.slice(-10) } });
      }
      customerWhere = { OR: phoneConds, tenantId };
    }
    const customer = await this.prisma.customer.findFirst({
      where: customerWhere,
    });
    if (!customer) return { sessionToken, visits: [] };

    const whereClause: any = {
      customerId: customer.id,
      tenantId,
      currentState: {
        notIn: ['COMPLETED', 'CANCELLED', 'NO_SHOW', 'MISSED', 'ABANDONED'],
      },
    };
    if (locationId) whereClause.locationId = locationId;

    const visits = await this.prisma.visit.findMany({
      where: whereClause,
      include: {
        service: {
          select: {
            id: true,
            name: true,
            expectedDuration: true,
            emaExpectedDuration: true,
            requireManualCheckIn: true,
          },
        },
        location: { select: { name: true, address: true, timezone: true } },
        queue: { select: { name: true, status: true } },
      },
      orderBy: { createdAt: 'asc' },
    });

    const enrichedVisits = await Promise.all(
      visits.map(async (visit) => {
        let position = 0;
        let estimatedWaitTime = 0;
        if (
          visit.currentState === 'WAITING' ||
          visit.currentState === 'CHECKED_IN'
        ) {
          const waitingAhead = await this.prisma.visit.count({
            where: {
              queueId: visit.queueId,
              currentState: { in: ['WAITING', 'CHECKED_IN'] },
              createdAt: { lt: visit.createdAt },
            },
          });
          position = waitingAhead + 1;
          estimatedWaitTime = await calculateAdvancedEWT(
            this.prisma,
            visit.queueId,
            visit.service?.id || null,
            waitingAhead,
            visit.service?.expectedDuration,
          );
        }
        return {
          id: visit.id,
          displayId: visit.displayId,
          accessToken: visit.accessToken,
          serviceName: visit.service?.name,
          locationName: visit.location?.name,
          timezone: visit.location?.timezone,
          scheduledTime: visit.scheduledTime,
          currentState: visit.currentState,
          position,
          estimatedWaitTime,
          requiresCheckIn: visit.service?.requireManualCheckIn || false,
        };
      }),
    );

    return { sessionToken, visits: enrichedVisits };
  }

  async confirmCheckIn(
    visitId: string,
    sessionToken: string,
    coords?: { latitude?: number; longitude?: number },
  ) {
    const otp = await this.prisma.checkInOtp.findFirst({
      where: {
        id: sessionToken,
        verified: true,
        createdAt: { gte: new Date(Date.now() - 30 * 60 * 1000) },
      },
    });
    if (!otp)
      throw new UnauthorizedException(
        'Session expired. Please re-enter your OTP.',
      );

    const visit = await this.prisma.visit.findFirst({
      where: { id: visitId, tenantId: otp.tenantId },
      include: {
        customer: { select: { name: true, phone: true, email: true } },
        service: {
          select: {
            id: true,
            name: true,
            expectedDuration: true,
            emaExpectedDuration: true,
          },
        },
        queue: { select: { id: true, name: true } },
        location: {
          select: {
            id: true,
            name: true,
            latitude: true,
            longitude: true,
            checkinRadiusMeters: true,
            timezone: true,
          },
        },
        tenant: {
          select: {
            name: true,
            subdomain: true,
            customPortalDomain: true,
            customPortalDomainStatus: true,
            customerExperience: true,
          },
        },
      },
    });
    if (!visit) throw new NotFoundException('Booking not found');

    const custExp =
      (visit.tenant?.customerExperience as Record<string, any> | null) || {};
    const radiusLimit =
      visit.location?.checkinRadiusMeters ??
      custExp?.geolocation?.checkinRadiusMeters;
    if (
      custExp?.geolocation?.enforceCheckinRadius &&
      radiusLimit &&
      visit.location?.latitude != null &&
      visit.location?.longitude != null
    ) {
      if (coords?.latitude == null || coords?.longitude == null) {
        throw new BadRequestException(
          'Location permission is required to check in at this branch.',
        );
      }
      const distMeters =
        haversineKm(
          coords.latitude,
          coords.longitude,
          visit.location.latitude,
          visit.location.longitude,
        ) * 1000;
      if (distMeters > radiusLimit) {
        throw new BadRequestException(
          `You appear to be ${formatDistance(distMeters)} away from ${visit.location.name}. Please move within ${formatDistance(radiusLimit)} to check in.`,
        );
      }
    }

    const isEmailOtp = otp.phone.includes('@');
    let confirmCustomerWhere: any;
    if (isEmailOtp) {
      confirmCustomerWhere = {
        email: { equals: otp.phone, mode: 'insensitive' },
        tenantId: otp.tenantId,
      };
    } else {
      const { variants, digits } = getPhoneVariants(otp.phone);
      const phoneConds: any[] = [{ phone: { in: variants } }];
      if (digits.length >= 7) {
        phoneConds.push({ phone: { contains: digits.slice(-10) } });
      }
      confirmCustomerWhere = { OR: phoneConds, tenantId: otp.tenantId };
    }
    const customer = await this.prisma.customer.findFirst({
      where: confirmCustomerWhere,
    });
    if (!customer || visit.customerId !== customer.id) {
      throw new UnauthorizedException(
        'This booking does not belong to your contact details',
      );
    }

    if (
      ['CHECKED_IN', 'IN_SERVICE', 'COMPLETED'].includes(visit.currentState)
    ) {
      return {
        success: true,
        alreadyCheckedIn: true,
        currentState: visit.currentState,
      };
    }

    // Self-serve arrival only: never revive a closed or unpaid booking.
    if (!['SCHEDULED', 'CREATED', 'WAITING'].includes(visit.currentState)) {
      throw new BadRequestException(
        'This booking cannot be checked in. Please ask at reception.',
      );
    }
    if (visit.scheduledTime) {
      assertCheckInDay(visit.scheduledTime, visit.location?.timezone);
    }

    const updated = await this.prisma.$transaction(async (tx) => {
      const u = await tx.visit.update({
        where: { id: visitId },
        data: {
          currentState: 'CHECKED_IN',
          waitingStart: new Date(),
          checkInTime: new Date(),
          priority: 10,
        },
      });
      await tx.outboxEvent.create({
        data: {
          type: 'VISIT_CHECKED_IN',
          payload: {
            visitId: u.id,
            queueId: u.queueId,
            tenantId: u.tenantId,
            source: 'SELF_SERVE',
          },
        },
      });
      if (visit.serviceId) {
        await this.visitStepService.instantiateStepsForVisit(
          u.tenantId,
          u.id,
          visit.serviceId,
          {
            accompanyingGuests: u.accompanyingGuests || 0,
            formResponses:
              (u.formResponses as Record<string, any>) || undefined,
            metadata: (u.metadata as Record<string, any>) || undefined,
          },
          tx,
        );
      }
      return u;
    });

    const phone = visit.customer?.phone || (isEmailOtp ? undefined : otp.phone);
    const email = visit.customer?.email || (isEmailOtp ? otp.phone : undefined);

    const waitingAhead = await this.prisma.visit.count({
      where: {
        queueId: visit.queueId,
        currentState: { in: ['WAITING', 'CHECKED_IN'] },
        createdAt: { lt: visit.createdAt },
      },
    });
    const position = waitingAhead + 1;
    const ewt = Math.ceil(
      waitingAhead *
        (visit.service?.emaExpectedDuration ||
          visit.service?.expectedDuration ||
          5),
    );
    const baseUrl = resolveTenantPortalBaseUrl(
      visit.tenant,
      process.env.DOMAIN_BASE ||
        process.env.NEXT_PUBLIC_DOMAIN_BASE ||
        'qmova.yqbuddy.com',
    );
    const statusUrl = `${baseUrl}/customer/status/${visit.accessToken}`;
    const msg =
      `✅ You've checked in at *${visit.location?.name || visit.tenant?.name}*!\n\n` +
      `📋 Booking: *${visit.service?.name}*\n` +
      `🔢 Your position: *#${position}*\n` +
      (ewt > 0 ? `⏱ Estimated wait: *${ewt} mins*\n\n` : '\n') +
      `Track your status: ${statusUrl}`;

    if (this.notificationOrchestrator && (phone || email)) {
      await this.notificationOrchestrator
        .dispatch(
          visit.tenantId,
          'WALK_IN_CHECKIN',
          {
            id: visit.id,
            displayId: visit.displayId || undefined,
            customerName: visit.customer?.name || undefined,
            customerPhone: phone,
            customerEmail: email,
            serviceId: visit.service?.id,
            serviceName: visit.service?.name,
            locationId: visit.location?.id,
            locationName: visit.location?.name || visit.tenant?.name,
            queuePosition: position,
            estimatedWaitMinutes: ewt,
            trackingUrl: statusUrl,
          },
          {
            title: `Checked In — ${visit.displayId || visit.service?.name || 'Ticket'}`,
            message: msg,
          },
        )
        .catch((e) =>
          this.logger.warn(
            `Omnichannel check-in dispatch failed: ${e?.message}`,
          ),
        );
    } else if (phone) {
      await this.notificationsService
        .sendWhatsAppMessage(phone, msg, visit.tenantId)
        .catch((e) =>
          this.logger.warn(
            `WhatsApp check-in confirmation failed: ${e.message}`,
          ),
        );
    }

    return {
      success: true,
      alreadyCheckedIn: false,
      currentState: updated.currentState,
      position,
      estimatedWaitTime: ewt,
      displayId: updated.displayId || visit.displayId,
      accessToken: visit.accessToken,
      queueId: visit.queueId,
      queueName: visit.queue?.name || null,
    };
  }
}
