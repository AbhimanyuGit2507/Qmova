import { matrixAllowsWhatsApp } from '../notifications/communication-config-resolver.service';
import { NotificationOrchestratorService } from '../notifications/notification-orchestrator.service';
import { Injectable, Logger, Optional } from '@nestjs/common';
import { Cron, CronExpression } from '@nestjs/schedule';
import { SingleInstance } from '../common/cron/single-instance.decorator';
import { PrismaService } from '../prisma/prisma.service';
import { withRlsBypass } from '../prisma/with-tenant';
import { WhatsappService } from '../whatsapp/whatsapp.service';
import { branchClock, isStaleVisit, unattendedSince } from './end-of-day';
import { resolveTenantPortalBaseUrl } from '@yq/shared';
import {
  delayNotificationMarker,
  resolveStageNotificationText,
} from '../visit-step/stage-notification.helper';

@Injectable()
export class VisitCron {
  private readonly logger = new Logger(VisitCron.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly whatsappService: WhatsappService,
    @Optional()
    private readonly notificationOrchestrator?: NotificationOrchestratorService,
  ) {}

  @Cron(CronExpression.EVERY_MINUTE)
  @SingleInstance('VisitCron.handleSlaMonitor', 50)
  async handleSlaMonitor() {
    this.logger.debug('Running SLA Monitor...');

    try {
      const waitingVisits = await withRlsBypass(this.prisma, (tx) =>
        tx.visit.findMany({
          where: {
            currentState: { in: ['WAITING', 'CHECKED_IN'] },
            slaStatus: { not: 'BREACHED' },
            service: { slaPolicyId: { not: null } },
            // Timers do not run while a queue is paused.
            OR: [{ queueId: null }, { queue: { status: { not: 'PAUSED' } } }],
          },
          include: {
            service: { include: { slaPolicy: true } },
            customer: true,
            tenant: true,
          },
        }),
      );

      for (const visit of waitingVisits) {
        if (!visit.waitingStart || !visit.service?.slaPolicy) continue;

        const waitTimeMs = Date.now() - new Date(visit.waitingStart).getTime();
        const waitTimeMins = Math.floor(waitTimeMs / 60000);
        const policy = visit.service.slaPolicy;

        let newStatus = visit.slaStatus;
        if (waitTimeMins >= policy.breachThresholdMins) {
          newStatus = 'BREACHED';
        } else if (waitTimeMins >= policy.warningThresholdMins) {
          newStatus = 'WARNING';
        }

        if (newStatus !== visit.slaStatus) {
          // Guarded update: only the run that changes the status sends alerts.
          const { count } = await withRlsBypass(this.prisma, async (tx) => {
            const res = await tx.visit.updateMany({
              where: { id: visit.id, slaStatus: visit.slaStatus },
              data: { slaStatus: newStatus },
            });
            if (res.count > 0) {
              await tx.outboxEvent.create({
                data: {
                  type: 'queue_status_changed',
                  payload: { tenantId: visit.tenantId, queueId: visit.queueId },
                },
              });
            }
            return res;
          });
          if (count === 0) continue;

          this.logger.log(
            `Visit ${visit.id} SLA status changed to ${newStatus}`,
          );

          // Notify managers on breach
          if (
            newStatus === 'BREACHED' &&
            policy.escalationPhones &&
            policy.escalationPhones.length > 0
          ) {
            const message = `🚨 SLA BREACH: Customer ${visit.customer.name} has been waiting for ${waitTimeMins} mins for ${visit.service.name}.`;
            for (const phone of policy.escalationPhones) {
              if (
                visit.tenant?.whatsappConnected &&
                visit.tenant?.whatsappInstanceId
              ) {
                try {
                  await this.whatsappService.sendMessage(
                    visit.tenant.whatsappInstanceId,
                    phone,
                    message,
                  );
                } catch (e) {
                  this.logger.error(
                    `Failed to send SLA breach alert to ${phone}: ${e}`,
                  );
                }
              }
            }
          }
        }
      }
    } catch (err) {
      this.logger.error('Error running SLA monitor', err);
    }
  }

  @Cron(CronExpression.EVERY_MINUTE)
  @SingleInstance('VisitCron.handleStepDelayNotifications', 50)
  async handleStepDelayNotifications() {
    this.logger.debug('Checking step delay notifications...');

    try {
      const activeSteps = await withRlsBypass(this.prisma, (tx) =>
        tx.visitStep.findMany({
          where: {
            status: 'ACTIVE',
            activatedAt: { not: null },
          },
          include: {
            templateStep: true,
            events: {
              where: {
                actorType: 'SYSTEM',
                notes: { startsWith: 'DELAY_NOTIFICATION:' },
              },
              select: { notes: true },
            },
            visit: {
              include: {
                customer: { select: { phone: true, name: true } },
                service: { select: { name: true } },
                location: { select: { name: true } },
                tenant: true,
              },
            },
          },
        }),
      );

      const now = new Date().getTime();

      for (const step of activeSteps) {
        if (!step.activatedAt) continue;
        const rules = step.templateStep?.notificationRules as any;
        if (!rules || !Array.isArray(rules)) continue;

        const delayRules = rules.filter(
          (r: any) =>
            r.trigger === 'DELAY' && typeof r.delayMinutes === 'number',
        );
        if (delayRules.length === 0) continue;

        const activeMs = now - step.activatedAt.getTime();
        const activeMins = Math.floor(activeMs / 60000);

        const visit = step.visit as any;
        const customerPhone = visit?.customer?.phone;
        const tenant = visit?.tenant;

        if (
          !customerPhone ||
          !tenant?.whatsappConnected ||
          !tenant?.whatsappInstanceId ||
          !matrixAllowsWhatsApp(tenant.communicationConfig, 'OP_05')
        ) {
          continue;
        }

        const sentMarkers = new Set(
          (step.events || [])
            .map((e: { notes: string | null }) => e.notes)
            .filter(Boolean) as string[],
        );

        for (let idx = 0; idx < delayRules.length; idx++) {
          const rule = delayRules[idx];
          const marker = delayNotificationMarker(rule, idx);
          if (activeMins < rule.delayMinutes || sentMarkers.has(marker)) {
            continue;
          }

          try {
            const message = await resolveStageNotificationText(
              this.prisma,
              step.tenantId,
              rule,
              {
                name: visit?.customer?.name,
                token: visit?.displayId,
                stage: step.name,
                service: visit?.service?.name,
                location: visit?.location?.name,
                elapsedMins: activeMins,
              },
            );
            await this.whatsappService.sendMessage(
              tenant.whatsappInstanceId,
              customerPhone,
              message,
            );
            await withRlsBypass(this.prisma, (tx) =>
              tx.visitStepEvent.create({
                data: {
                  visitStepId: step.id,
                  visitId: step.visitId,
                  tenantId: step.tenantId,
                  eventType: 'STAFF_NOTE',
                  actorType: 'SYSTEM',
                  notes: marker,
                  payload: { delayMinutes: rule.delayMinutes, activeMins },
                },
              }),
            );
            sentMarkers.add(marker);
            this.logger.log(
              `Sent DELAY notification for step ${step.id} to ${customerPhone}`,
            );
          } catch (e) {
            this.logger.error(
              `Failed to send DELAY notification for step ${step.id}: ${e}`,
            );
          }
        }
      }
    } catch (e) {
      this.logger.error('Step delay notifications failed', e);
    }
  }

  @Cron(CronExpression.EVERY_HOUR)
  @SingleInstance('VisitCron.handleEndOfDaySweeps', 3500)
  async handleEndOfDaySweeps() {
    this.logger.log('Starting Timezone-Aware End-of-Day Visit Sweep...');

    try {
      const now = new Date();
      const locations = await withRlsBypass(this.prisma, (tx) =>
        tx.location.findMany({
          select: {
            id: true,
            tenantId: true,
            name: true,
            timezone: true,
            businessHours: true,
          },
        }),
      );

      for (const loc of locations) {
        const openVisits = await withRlsBypass(this.prisma, (tx) =>
          tx.visit.findMany({
            where: {
              locationId: loc.id,
              // PENDING_PAYMENT is left to
              // TasksService.handleAbandonedPaymentsCleanup, which asks
              // Stripe/Paystack before cancelling.
              currentState: {
                in: [
                  'WAITING',
                  'CHECKED_IN',
                  'CALLED',
                  'ON_HOLD',
                  'IN_SERVICE',
                ],
              },
            },
            include: { customer: true, tenant: true },
          }),
        );
        const stale = openVisits.filter((v) => isStaleVisit(v, loc, now));
        if (stale.length === 0) continue;

        const inService = stale.filter((v) => v.currentState === 'IN_SERVICE');
        const waiting = stale.filter((v) => v.currentState !== 'IN_SERVICE');
        // Someone acting on a visit between the read and the write wins.
        const untouched = (visits: typeof stale) => ({
          OR: visits.map((v) => ({
            id: v.id,
            currentState: v.currentState,
            updatedAt: v.updatedAt,
          })),
        });

        if (waiting.length > 0) {
          const { count } = await withRlsBypass(this.prisma, (tx) =>
            tx.visit.updateMany({
              where: untouched(waiting),
              data: {
                currentState: 'NO_SHOW',
                updatedAt: now,
                cancelReason: 'Closed automatically: left open after hours',
              },
            }),
          );
          this.logger.log(
            `[Hourly Sweep] Closed ${count} unattended visits at location ${loc.name}.`,
          );

          // Only on the day itself: a message about yesterday, or in the small
          // hours, helps nobody.
          const { zoned } = branchClock(now, loc.timezone);
          if (zoned.getHours() === 23) {
            for (const visit of waiting) {
              if (
                visit.customer?.phone &&
                visit.tenant?.whatsappConnected &&
                visit.tenant?.whatsappInstanceId
              ) {
                try {
                  const message = `Hi ${visit.customer.name}, we're sorry we missed you today! We have closed for the day and your place in the waitlist has been cancelled. Please visit us again tomorrow.`;
                  await this.whatsappService.sendMessage(
                    visit.tenant.whatsappInstanceId,
                    visit.customer.phone,
                    message,
                  );
                } catch (err) {
                  this.logger.warn(
                    `Failed to send closing message for visit ${visit.id}: ${err}`,
                  );
                }
              }
            }
          }
        }

        if (inService.length > 0) {
          const { count } = await withRlsBypass(this.prisma, (tx) =>
            tx.visit.updateMany({
              where: untouched(inService),
              data: {
                currentState: 'COMPLETED',
                completedAt: now,
                updatedAt: now,
                cancelReason: 'Day Rollover Auto-Complete',
              },
            }),
          );
          this.logger.log(
            `[Hourly Sweep] Auto-completed ${count} in-service visits at location ${loc.name}.`,
          );
        }
      }

      this.logger.log(
        'Timezone-Aware End-of-Day Visit Sweep completed successfully.',
      );
    } catch (error) {
      this.logger.error(
        'Error during Timezone-Aware End-of-Day Visit Sweep:',
        error,
      );
    }
  }

  @Cron(CronExpression.EVERY_HOUR)
  @SingleInstance('VisitCron.handleAppointmentReminders', 3500)
  async handleAppointmentReminders() {
    this.logger.log('Starting Appointment Reminders check...');
    try {
      const now = new Date();

      // Calculate time windows
      const in24hStart = new Date(now.getTime() + 23 * 60 * 60 * 1000);
      const in24hEnd = new Date(now.getTime() + 25 * 60 * 60 * 1000);

      const in2hStart = new Date(now.getTime() + 1 * 60 * 60 * 1000);
      const in2hEnd = new Date(now.getTime() + 3 * 60 * 60 * 1000);

      // We will check Visits that have scheduledTime
      const upcomingVisits = await withRlsBypass(this.prisma, (tx) =>
        tx.visit.findMany({
          where: {
            scheduledTime: { not: null },
            currentState: { in: ['SCHEDULED', 'CREATED'] },
            OR: [
              { scheduledTime: { gte: in24hStart, lte: in24hEnd } },
              { scheduledTime: { gte: in2hStart, lte: in2hEnd } },
            ],
          },
          include: {
            customer: true,
            service: { select: { id: true, name: true } },
            location: { select: { id: true, name: true, timezone: true } },
            tenant: {
              include: {
                subscriptions: {
                  include: { plan: true },
                  where: { status: { in: ['ACTIVE', 'TRIAL', 'PAST_DUE'] } },
                },
              },
            },
          },
        }),
      );

      for (const visit of upcomingVisits) {
        if (!visit.customer?.phone && !visit.customer?.email) continue;

        // Check if reminder was already sent via metadata
        const metadata = (visit.metadata as any) || {};
        const remindersSent = metadata.remindersSent || [];

        // Determine which reminder window this falls into
        const is24h =
          visit.scheduledTime! >= in24hStart &&
          visit.scheduledTime! <= in24hEnd;
        const reminderType = is24h ? '24h' : '2h';
        const eventType = is24h
          ? 'APPOINTMENT_REMINDER_24H'
          : 'APPOINTMENT_REMINDER_2H';

        if (remindersSent.includes(reminderType)) continue;
        if (
          !this.notificationOrchestrator &&
          (!visit.customer?.phone ||
            !visit.tenant?.whatsappConnected ||
            !visit.tenant?.whatsappInstanceId ||
            !matrixAllowsWhatsApp(
              visit.tenant?.communicationConfig,
              is24h ? 'OP_03' : 'OP_04',
            ))
        ) {
          continue;
        }

        const sub = visit.tenant.subscriptions as any;
        let planFeatures: any = sub?.plan?.features || {};
        if (typeof planFeatures === 'string') {
          try {
            planFeatures = JSON.parse(planFeatures);
          } catch (e) {}
        }
        const isWhiteLabel =
          sub?.status === 'TRIAL' ||
          planFeatures.customBranding === true ||
          planFeatures.whiteLabeling === true ||
          visit.tenant.customPortalDomainStatus === 'VERIFIED';
        const watermark = isWhiteLabel ? '' : '\n\nPowered by Qmova';

        const portalBase = resolveTenantPortalBaseUrl(
          visit.tenant,
          process.env.DOMAIN_BASE ||
            process.env.NEXT_PUBLIC_DOMAIN_BASE ||
            'qmova.yqbuddy.com',
        );
        const statusUrl = visit.accessToken
          ? `${portalBase}/customer/status/${visit.accessToken}`
          : undefined;
        const linkText = statusUrl
          ? ` Track your status here: ${statusUrl}`
          : '';
        const tz = visit.location?.timezone || undefined;
        const formattedDate = new Intl.DateTimeFormat('en-US', {
          day: '2-digit',
          month: 'short',
          hour: '2-digit',
          minute: '2-digit',
          hour12: true,
          ...(tz ? { timeZone: tz } : {}),
        }).format(new Date(visit.scheduledTime!));

        const message = `Reminder: Hi ${visit.customer.name || 'Customer'}, your appointment is scheduled for ${formattedDate}.${linkText}${watermark}`;

        try {
          let dispatched = false;
          if (this.notificationOrchestrator) {
            const res = await this.notificationOrchestrator.dispatch(
              visit.tenantId,
              eventType,
              {
                id: visit.id,
                accessToken: visit.accessToken ?? undefined,
                displayId: visit.displayId ?? undefined,
                customerName: visit.customer.name ?? undefined,
                customerPhone: visit.customer.phone ?? undefined,
                customerEmail: visit.customer.email ?? undefined,
                serviceId: visit.serviceId,
                serviceName: visit.service?.name ?? undefined,
                locationId: visit.locationId,
                locationName: visit.location?.name ?? undefined,
                locationTimezone: tz,
                trackingUrl: statusUrl,
                scheduledTime: visit.scheduledTime ?? undefined,
              },
              {
                title: `Upcoming Appointment Reminder`,
                message,
              },
            );
            const ch: any = res?.channels || {};
            dispatched = Boolean(ch.webPush || ch.email || ch.whatsappSent);
          } else if (visit.customer.phone && visit.tenant?.whatsappInstanceId) {
            await this.whatsappService.sendMessage(
              visit.tenant.whatsappInstanceId,
              visit.customer.phone,
              message,
            );
            dispatched = true;
          }

          if (!dispatched) continue;

          // Update metadata to record sent reminder
          remindersSent.push(reminderType);
          await withRlsBypass(this.prisma, (tx) =>
            tx.visit.update({
              where: { id: visit.id },
              data: { metadata: { ...metadata, remindersSent } },
            }),
          );
          this.logger.log(
            `Sent ${reminderType} reminder to ${visit.customer.phone} for visit ${visit.id}`,
          );
        } catch (err) {
          this.logger.error(
            `Failed to send ${reminderType} reminder for visit ${visit.id}`,
            err,
          );
        }
      }

      // Also do the same for the Appointment CRM model
      const upcomingAppointments = await withRlsBypass(this.prisma, (tx) =>
        tx.appointment.findMany({
          where: {
            status: { in: ['SCHEDULED'] },
            // Appointments already turned into a visit get the visit reminder.
            visits: { none: {} },
            OR: [
              { scheduledStart: { gte: in24hStart, lte: in24hEnd } },
              { scheduledStart: { gte: in2hStart, lte: in2hEnd } },
            ],
          },
          include: {
            customer: true,
            tenant: {
              include: {
                subscriptions: {
                  include: { plan: true },
                  where: { status: { in: ['ACTIVE', 'TRIAL', 'PAST_DUE'] } },
                },
              },
            },
          },
        }),
      );

      for (const appt of upcomingAppointments) {
        if (
          !appt.customer?.phone ||
          !appt.tenant?.whatsappConnected ||
          !appt.tenant?.whatsappInstanceId
        )
          continue;

        const is24h =
          appt.scheduledStart >= in24hStart && appt.scheduledStart <= in24hEnd;
        const reminderType = is24h ? '24h' : '2h';

        // For Appointment model, we can parse reminderStatus
        // e.g. reminderStatus = "SENT_24H,SENT_2H"
        const sentList = appt.reminderStatus
          ? appt.reminderStatus.split(',')
          : [];
        if (sentList.includes(reminderType)) continue;
        if (
          !matrixAllowsWhatsApp(
            appt.tenant.communicationConfig,
            is24h ? 'OP_03' : 'OP_04',
          )
        )
          continue;

        const sub = appt.tenant.subscriptions;
        let planFeatures: any = sub?.plan?.features || {};
        if (typeof planFeatures === 'string') {
          try {
            planFeatures = JSON.parse(planFeatures);
          } catch (e) {}
        }
        const isApptWhiteLabel =
          sub?.status === 'TRIAL' ||
          planFeatures.customBranding === true ||
          planFeatures.whiteLabeling === true ||
          appt.tenant.customPortalDomainStatus === 'VERIFIED';
        const watermark = isApptWhiteLabel ? '' : '\n\nPowered by Qmova';

        const formattedDate = new Intl.DateTimeFormat('en-US', {
          day: '2-digit',
          month: 'short',
          hour: '2-digit',
          minute: '2-digit',
          hour12: true,
        }).format(new Date(appt.scheduledStart));

        const message = `Reminder: Hi ${appt.customer.name}, your appointment is scheduled for ${formattedDate}.${watermark}`;

        try {
          await this.whatsappService.sendMessage(
            appt.tenant.whatsappInstanceId,
            appt.customer.phone,
            message,
          );

          sentList.push(reminderType);
          await withRlsBypass(this.prisma, (tx) =>
            tx.appointment.update({
              where: { id: appt.id },
              data: { reminderStatus: sentList.join(',') },
            }),
          );
          this.logger.log(
            `Sent ${reminderType} reminder to ${appt.customer.phone} for appointment ${appt.id}`,
          );
        } catch (err) {
          this.logger.error(
            `Failed to send ${reminderType} reminder for appointment ${appt.id}`,
            err,
          );
        }
      }

      this.logger.log('Appointment Reminders check completed.');
    } catch (error) {
      this.logger.error('Error during Appointment Reminders check:', error);
    }
  }
  @Cron(CronExpression.EVERY_MINUTE)
  @SingleInstance('VisitCron.handleDeferredSteps', 50)
  async handleDeferredSteps() {
    this.logger.debug('Running Deferred Steps Monitor...');
    try {
      const now = new Date();

      const readySteps = await withRlsBypass(this.prisma, (tx) =>
        tx.visitStep.findMany({
          where: {
            status: 'DEFERRED',
            deferredUntil: { lte: now },
          },
        }),
      );

      if (readySteps.length === 0) return;

      this.logger.log(
        `Found ${readySteps.length} deferred steps ready to activate.`,
      );

      await withRlsBypass(this.prisma, async (tx) => {
        for (const step of readySteps) {
          await tx.visitStep.update({
            where: { id: step.id },
            data: {
              status: 'PENDING',
              deferredUntil: null, // Clear it once processed
            },
          });

          await tx.outboxEvent.create({
            data: {
              type: 'STEP_ACTIVATED',
              payload: {
                visitStepId: step.id,
                visitId: step.visitId,
                tenantId: step.tenantId,
              },
            },
          });
        }
      });
    } catch (err) {
      this.logger.error('Error during Deferred Steps Monitor:', err);
    }
  }

  /**
   * Sweep stale PENDING booking payments that never reached a payment
   * provider (no Stripe intent, no Paystack reference).
   *
   * PENDING_PAYMENT visits, and payments that DO carry a provider reference,
   * are deliberately left alone here: TasksService.handleAbandonedPaymentsCleanup
   * asks Stripe/Paystack for the real status before cancelling, so a slow
   * 3-D Secure or EFT checkout that succeeds after 15 minutes is reconciled
   * instead of being cancelled while the customer has already paid.
   */
  @Cron(CronExpression.EVERY_5_MINUTES)
  @SingleInstance('VisitCron.handlePendingPaymentExpiration', 280)
  async handlePendingPaymentExpiration() {
    const fifteenMinutesAgo = new Date(Date.now() - 15 * 60 * 1000);
    try {
      const sweptPayments = await withRlsBypass(this.prisma, (tx) =>
        tx.bookingPayment.updateMany({
          where: {
            status: 'PENDING',
            createdAt: { lt: fifteenMinutesAgo },
            stripePaymentIntentId: null,
            paystackReference: null,
            OR: [
              { visitId: null },
              { visit: { currentState: { not: 'PENDING_PAYMENT' } } },
            ],
          },
          data: {
            status: 'CANCELLED',
            refundReason: 'Checkout abandoned by customer',
          },
        }),
      );

      if (sweptPayments.count > 0) {
        this.logger.log(
          `Auto-cancelled ${sweptPayments.count} stale PENDING payments with no provider checkout.`,
        );
      }
    } catch (err: any) {
      this.logger.error(
        `Failed to sweep stale pending payments: ${err.message}`,
        err.stack,
      );
    }
  }

  /**
   * Auto-mark visits as NO_SHOW if they exceed their service's maxOverdueMinutes threshold.
   * Default threshold is 60 minutes (1 hour). Threshold of 0 disables auto-no-show.
   * Only covers people who are keeping us waiting (see unattendedSince): a booking
   * nobody turned up for, or a called customer who did not come forward.
   */
  @Cron(CronExpression.EVERY_MINUTE)
  @SingleInstance('VisitCron.handleOverdueVisitsSweep', 50)
  async handleOverdueVisitsSweep() {
    try {
      const now = new Date();
      const nowMs = now.getTime();

      const activeVisits = await withRlsBypass(this.prisma, (tx) =>
        tx.visit.findMany({
          where: {
            OR: [
              {
                currentState: {
                  in: ['SCHEDULED', 'CREATED', 'PENDING_PAYMENT'],
                },
                OR: [{ scheduledTime: null }, { scheduledTime: { lte: now } }],
              },
              { currentState: 'CALLED' },
            ],
            service: { maxOverdueMinutes: { gt: 0 } },
          },
          orderBy: { createdAt: 'asc' },
          include: {
            customer: { select: { name: true, phone: true, email: true } },
            service: {
              select: { id: true, name: true, maxOverdueMinutes: true },
            },
            location: { select: { id: true, name: true, timezone: true } },
            tenant: {
              select: {
                name: true,
                subdomain: true,
                customPortalDomain: true,
                customPortalDomainStatus: true,
                whatsappConnected: true,
                whatsappInstanceId: true,
                communicationConfig: true,
              },
            },
          },
          take: 1000,
        }),
      );

      if (!activeVisits || activeVisits.length === 0) return;

      for (const visit of activeVisits) {
        const limitMins = visit.service?.maxOverdueMinutes ?? 60;
        if (limitMins <= 0) continue; // 0 disables auto-no-show

        const limitMs = limitMins * 60 * 1000;
        let isOverdue = false;
        let reason = '';

        const since = unattendedSince(visit);
        if (since && nowMs >= since.getTime() + limitMs) {
          isOverdue = true;
          reason =
            visit.currentState === 'CALLED'
              ? `Auto No-Show: Did not come forward within ${limitMins}m of being called`
              : `Auto No-Show: Appointment unattended after ${limitMins}m grace period`;
        }

        if (!isOverdue && visit.scheduledTime && !visit.checkInTime) {
          const schedMs = new Date(visit.scheduledTime).getTime();
          const existingMeta =
            typeof visit.metadata === 'object' && visit.metadata !== null
              ? (visit.metadata as Record<string, any>)
              : {};
          const nudgeDelayMs = 10 * 60 * 1000;
          if (
            (visit.currentState === 'SCHEDULED' ||
              visit.currentState === 'CREATED') &&
            limitMins >= 20 &&
            nowMs >= schedMs + nudgeDelayMs &&
            !existingMeta.lateNudgeSentAt &&
            !existingMeta.runningLate &&
            (visit.customer?.phone || visit.customer?.email)
          ) {
            const domainBase =
              process.env.DOMAIN_BASE ||
              process.env.NEXT_PUBLIC_DOMAIN_BASE ||
              'qmova.yqbuddy.com';
            const portalBase = resolveTenantPortalBaseUrl(
              visit.tenant,
              domainBase,
            );
            const trackingUrl = `${portalBase}/customer/status/${visit.accessToken || visit.id}`;
            const minsLeft = Math.max(
              1,
              Math.ceil((schedMs + limitMs - nowMs) / 60000),
            );
            const msg =
              `Hi ${visit.customer.name || 'there'}, your ${visit.service?.name || 'appointment'} at ${visit.tenant?.name || 'our branch'} started ~10 mins ago.\n\n` +
              `If you've arrived, tap Check In; if you're delayed, let the team know or reschedule within ${minsLeft}m before automatic no-show:\n${trackingUrl}`;

            let nudgeSent = false;
            if (this.notificationOrchestrator) {
              const res = await this.notificationOrchestrator
                .dispatch(
                  visit.tenantId,
                  'APPOINTMENT_LATE_NUDGE',
                  {
                    id: visit.id,
                    accessToken: visit.accessToken ?? undefined,
                    displayId: visit.displayId ?? undefined,
                    customerName: visit.customer?.name ?? undefined,
                    customerPhone: visit.customer?.phone ?? undefined,
                    customerEmail: visit.customer?.email ?? undefined,
                    serviceId: visit.serviceId,
                    serviceName: visit.service?.name ?? undefined,
                    locationId: visit.locationId,
                    locationName: visit.location?.name ?? undefined,
                    locationTimezone:
                      (visit as any).location?.timezone ?? undefined,
                    trackingUrl,
                    scheduledTime: visit.scheduledTime ?? undefined,
                  },
                  {
                    title: 'Appointment Check-In Reminder',
                    message: msg,
                  },
                )
                .catch(() => null);
              const ch: any = res?.channels || {};
              nudgeSent = Boolean(ch.webPush || ch.email || ch.whatsappSent);
            } else if (
              visit.customer?.phone &&
              visit.tenant?.whatsappConnected &&
              visit.tenant?.whatsappInstanceId &&
              matrixAllowsWhatsApp(visit.tenant.communicationConfig, 'OP_04')
            ) {
              await this.whatsappService
                .sendMessage(
                  visit.tenant.whatsappInstanceId,
                  visit.customer.phone,
                  msg,
                )
                .catch((err) =>
                  this.logger.warn(
                    `Late check-in nudge failed for visit ${visit.id}: ${err instanceof Error ? err.message : err}`,
                  ),
                );
              nudgeSent = true;
            }

            if (nudgeSent) {
              await withRlsBypass(this.prisma, (tx) =>
                tx.visit.update({
                  where: { id: visit.id },
                  data: {
                    metadata: {
                      ...existingMeta,
                      lateNudgeSentAt: now.toISOString(),
                    },
                  },
                }),
              ).catch(() => null);
            }
          }
        }

        if (isOverdue) {
          this.logger.log(
            `[Overdue Sweep] Marking visit ${visit.id} (${visit.displayId || 'TKT'}) as NO_SHOW. Reason: ${reason}`,
          );

          const existingMeta =
            typeof visit.metadata === 'object' && visit.metadata !== null
              ? (visit.metadata as Record<string, any>)
              : {};

          await withRlsBypass(this.prisma, async (tx) => {
            await tx.visit.update({
              where: { id: visit.id, currentState: visit.currentState },
              data: {
                currentState: 'NO_SHOW',
                completedAt: now,
                cancelReason: reason,
                metadata: {
                  ...existingMeta,
                  noShow: {
                    markedAt: now.toISOString(),
                    reason,
                    automated: true,
                    maxOverdueMinutes: limitMins,
                  },
                },
              },
            });

            await tx.visitStep
              .updateMany({
                where: { visitId: visit.id, status: { not: 'DONE' } },
                data: { status: 'SKIPPED', skippedAt: now },
              })
              .catch(() => null);

            if (visit.appointmentId) {
              await tx.appointment
                .update({
                  where: { id: visit.appointmentId },
                  data: { status: 'NO_SHOW' },
                })
                .catch((err) =>
                  this.logger.warn(
                    `Failed to update appointment ${visit.appointmentId} to NO_SHOW: ${err}`,
                  ),
                );
            }

            // Emit VISIT_MISSED outbox event so UI and real-time sockets update immediately
            await tx.outboxEvent.create({
              data: {
                type: 'VISIT_MISSED',
                payload: {
                  visitId: visit.id,
                  queueId: visit.queueId,
                  tenantId: visit.tenantId,
                  reason,
                },
              },
            });
          });
        }
      }
    } catch (err: any) {
      this.logger.error(
        `Failed during overdue visits sweep: ${err.message}`,
        err.stack,
      );
    }
  }
}
