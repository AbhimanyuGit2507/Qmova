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

    const oneHourAgo = new Date(Date.now() - 60 * 60 * 1000);
    const recentOtps = await this.prisma.checkInOtp.count({
      where: { phone: identifier, tenantId, createdAt: { gte: oneHourAgo } },
    });
    if (recentOtps >= 3) {
      throw new BadRequestException(
        'Too many OTP requests. Please wait before trying again.',
      );
    }

    const code = Math.floor(100000 + Math.random() * 900000).toString();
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
    try {
      await this.notificationsService.sendWhatsAppMessage(
        cleanPhone!,
        message,
        tenantId,
      );
    } catch (err) {
      this.logger.warn(
        `WhatsApp OTP delivery failed for ${cleanPhone}. [DEV OTP] Code: ${code}`,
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

    const otp = await this.prisma.checkInOtp.findFirst({
      where: {
        phone: identifier,
        tenantId,
        code,
        verified: false,
        expiresAt: { gte: new Date() },
      },
      orderBy: { createdAt: 'desc' },
    });

    if (!otp)
      throw new UnauthorizedException(
        'Invalid or expired OTP. Please request a new one.',
      );

    await this.prisma.checkInOtp.update({
      where: { id: otp.id },
      data: { verified: true },
    });

    const sessionToken = otp.id;

    const customer = await this.prisma.customer.findFirst({
      where: cleanEmail
        ? { email: { equals: cleanEmail, mode: 'insensitive' }, tenantId }
        : { phone: cleanPhone!, tenantId },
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
        location: { select: { name: true, address: true } },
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

  async confirmCheckIn(visitId: string, sessionToken: string) {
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
        location: { select: { id: true, name: true } },
        tenant: { select: { name: true } },
      },
    });
    if (!visit) throw new NotFoundException('Booking not found');

    const isEmailOtp = otp.phone.includes('@');
    const customer = await this.prisma.customer.findFirst({
      where: isEmailOtp
        ? {
            email: { equals: otp.phone, mode: 'insensitive' },
            tenantId: otp.tenantId,
          }
        : { phone: otp.phone, tenantId: otp.tenantId },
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
            formResponses: (u.formResponses as Record<string, any>) || undefined,
            metadata: (u.metadata as Record<string, any>) || undefined,
          },
          tx,
        );
      }
      return u;
    });

    const phone = visit.customer?.phone || (isEmailOtp ? undefined : otp.phone);
    const email =
      visit.customer?.email || (isEmailOtp ? otp.phone : undefined);

    const waitingAhead = await this.prisma.visit.count({
      where: {
        queueId: visit.queueId,
        currentState: { in: ['WAITING', 'CHECKED_IN'] },
        createdAt: { lt: visit.createdAt },
      },
    });
    const position = waitingAhead + 1;
    const ewt =
      waitingAhead *
      (visit.service?.emaExpectedDuration ||
        visit.service?.expectedDuration ||
        5);
    const baseUrl =
      process.env.APP_URL ||
      process.env.NEXT_PUBLIC_APP_URL ||
      'https://app.qmova.yqbuddy.com';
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
    };
  }
}
