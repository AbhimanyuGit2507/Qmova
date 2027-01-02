import { codeMessage } from '../visit/code-message';
import { assertNearBranch } from '../visit/near-branch';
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
import { queuePlace } from '../visit/queue-place';
import { VisitStepService } from '../visit-step/visit-step.service';
import { RedisService } from '../redis/redis.service';
import {
  contactKey,
  getPhoneVariants,
  provesPhone,
} from '../common/phone.util';
import { ticketUrl } from '../utils/portal-url';
import { assertCheckInDay } from '../visit/check-in-day';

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
      include: { subscriptions: { include: { plan: true } } },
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
    const recentOtps = await this.prisma.checkInOtp.findMany({
      where: { tenantId, createdAt: { gte: oneHourAgo } },
      select: { phone: true },
    });
    const asked = recentOtps.filter(
      (otp) => contactKey(otp.phone) === contactKey(identifier),
    );
    if (asked.length >= 3) {
      throw new BadRequestException(
        'Too many codes asked for. Please wait a while and try again.',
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
        message: 'We sent a code to your email address.',
      };
    }

    const message = codeMessage(tenant, code);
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
      message: 'We sent a code to your WhatsApp.',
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

    const failsKey = `checkin:otp:fails:${tenantId}:${contactKey(identifier)}`;
    if (this.redisService) {
      const fails = Number((await this.redisService.client.get(failsKey)) || 0);
      if (fails >= 5) {
        throw new UnauthorizedException(
          'Too many wrong codes. Please ask for a new one.',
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
        'That code is wrong or too old. Please ask for a new one.',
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
    // Families share a number, so this can be more than one person.
    const whereClause: any = {
      customer: customerWhere,
      tenantId,
      currentState: {
        notIn: ['COMPLETED', 'CANCELLED', 'NO_SHOW', 'MISSED', 'ABANDONED'],
      },
    };
    if (locationId) whereClause.locationId = locationId;

    const found = await this.prisma.visit.findMany({
      where: whereClause,
      include: {
        customer: { select: { phone: true } },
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
    const visits = found.filter(
      (v) => cleanEmail || provesPhone(cleanPhone, v.customer?.phone),
    );

    const enrichedVisits = await Promise.all(
      visits.map(async (visit) => {
        let position = 0;
        let estimatedWaitTime = 0;
        if (
          visit.currentState === 'WAITING' ||
          visit.currentState === 'CHECKED_IN'
        ) {
          const place = await queuePlace(this.prisma, visit);
          position = place.position;
          estimatedWaitTime = place.waitMinutes;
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
    // Without this check an absent value would match any code of the last half hour.
    if (typeof sessionToken !== 'string' || !sessionToken) {
      throw new UnauthorizedException('Please ask for a new code.');
    }
    const otp = await this.prisma.checkInOtp.findFirst({
      where: {
        id: sessionToken,
        verified: true,
        createdAt: { gte: new Date(Date.now() - 30 * 60 * 1000) },
      },
    });
    if (!otp)
      throw new UnauthorizedException(
        'This took too long. Please ask for a new code.',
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

    assertNearBranch(visit.tenant?.customerExperience, visit.location, coords);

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
    const owns = await this.prisma.customer.count({
      where: { ...confirmCustomerWhere, id: visit.customerId },
    });
    if (
      !owns ||
      (!isEmailOtp && !provesPhone(otp.phone, visit.customer?.phone))
    ) {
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

    const { position, waitMinutes: ewt } = await queuePlace(this.prisma, {
      ...visit,
      ...updated,
    });
    if (this.notificationOrchestrator && (phone || email)) {
      await this.notificationOrchestrator
        .dispatch(visit.tenantId, 'WALK_IN_CHECKIN', {
          id: visit.id,
          accessToken: visit.accessToken,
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
          trackingUrl: ticketUrl(visit),
        })
        .catch((e) =>
          this.logger.warn(
            `Omnichannel check-in dispatch failed: ${e?.message}`,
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
