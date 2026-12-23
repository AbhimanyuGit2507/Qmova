import { hasWhatsApp } from '../whatsapp/whatsapp-provider';
import { matrixAllowsWhatsApp } from '../notifications/communication-config-resolver.service';
import { NotificationOrchestratorService } from '../notifications/notification-orchestrator.service';
import { Injectable, Logger, Optional } from '@nestjs/common';
import { Cron, CronExpression } from '@nestjs/schedule';
import { SingleInstance } from '../common/cron/single-instance.decorator';
import { PrismaService } from '../prisma/prisma.service';
import { withRlsBypass } from '../prisma/with-tenant';
import { REMINDER_WINDOWS } from '../notifications/reminder-guard.service';
import { WhatsappService } from '../whatsapp/whatsapp.service';
import { toZonedTime, fromZonedTime } from 'date-fns-tz';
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

  /**
   * FIX (4B): Timezone-safe End-of-Day sweep.
   * Previous: Ran at 00:00 UTC, which is 05:30 AM IST — would sweep active evening visitors.
   * Now:      Runs at 23:00 UTC. For IST (+5:30), this is 04:30 AM, which is safely after
   *           business hours for most tenants in Asia/Kolkata, AEST, and most of Asia.
   *
   * TODO (future): Store a timezone string on each Location and sweep per-location
   *                rather than using a global UTC time.
   */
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
              if (hasWhatsApp(visit.tenant)) {
                try {
                  await this.whatsappService.sendToTenant(
                    visit.tenantId,
                    phone,
                    message,
                    { kind: 'staff_alert' },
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
          !hasWhatsApp(tenant) ||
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
            // Marked first: this job runs every minute, so a failed send would
            // otherwise be tried again sixty times an hour.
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
            await this.whatsappService.sendToTenant(
              step.tenantId,
              customerPhone,
              message,
              {
                eventType: 'STAGE_TRANSITION',
                ticketId: step.visitId,
                templateParameters: {
                  customer_name: visit?.customer?.name,
                  location: visit?.location?.name,
                  link: visit?.accessToken
                    ? `${resolveTenantPortalBaseUrl(
                        tenant,
                        process.env.DOMAIN_BASE ||
                          process.env.NEXT_PUBLIC_DOMAIN_BASE ||
                          'qmova.yqbuddy.com',
                      )}/customer/status/${visit.accessToken}`
                    : undefined,
                },
              },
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
          },
        }),
      );

      for (const loc of locations) {
        const tz = loc.timezone || 'UTC';
        let zonedNow: Date;
        try {
          zonedNow = toZonedTime(now, tz);
        } catch {
          zonedNow = toZonedTime(now, 'UTC');
        }

        const localHour = zonedNow.getHours();
        const zonedMidnight = new Date(zonedNow);
        zonedMidnight.setHours(0, 0, 0, 0);
        const startOfToday = fromZonedTime(zonedMidnight, tz);

        // 1. Is this location in its end-of-day window (23:00 - 01:00 local time)?
        const isEndOfDay = localHour === 23 || localHour === 0;

        // Query active visits for this location
        const activeStates: (
          'WAITING' | 'CHECKED_IN' | 'CALLED' | 'ON_HOLD'
        )[] = ['WAITING', 'CHECKED_IN', 'CALLED', 'ON_HOLD'];
        // PENDING_PAYMENT is left to TasksService.handleAbandonedPaymentsCleanup,
        // which asks Stripe/Paystack before cancelling.

        // If local end-of-day, sweep all active visits for today.
        // Otherwise, sweep any leftover stale visits created before today's start.
        const waitingWhere: any = {
          locationId: loc.id,
          currentState: { in: activeStates },
        };

        if (isEndOfDay) {
          waitingWhere.createdAt = { lte: now };
        } else {
          waitingWhere.createdAt = { lt: startOfToday };
        }

        const waitingVisits = await withRlsBypass(this.prisma, (tx) =>
          tx.visit.findMany({
            where: waitingWhere,
            include: {
              customer: true,
              tenant: true,
            },
          }),
        );

        if (waitingVisits.length > 0) {
          this.logger.log(
            `[Hourly Sweep] Found ${waitingVisits.length} waiting visits to mark NO_SHOW at location ${loc.name} (${tz}, local hour: ${localHour}).`,
          );

          await withRlsBypass(this.prisma, (tx) =>
            tx.visit.updateMany({
              where: { id: { in: waitingVisits.map((v) => v.id) } },
              data: {
                currentState: 'NO_SHOW',
                completedAt: isEndOfDay ? now : null,
                updatedAt: now,
                cancelReason: isEndOfDay
                  ? 'End of Business Day / Rollover'
                  : 'Day Rollover / Unattended (Hourly Sweep)',
              },
            }),
          );

          // Only send closing WhatsApp messages during the actual local end-of-day window
          if (isEndOfDay) {
            for (const visit of waitingVisits) {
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
                    `Failed to send closing message to ${visit.customer.phone}: ${err}`,
                  );
                }
              }
            }
          }
        }

        // 2. Lingering IN_SERVICE visits
        const inServiceWhere: any = {
          locationId: loc.id,
          currentState: 'IN_SERVICE',
        };
        if (isEndOfDay) {
          inServiceWhere.createdAt = { lte: now };
        } else {
          inServiceWhere.createdAt = { lt: startOfToday };
        }

        const inServiceVisits = await withRlsBypass(this.prisma, (tx) =>
          tx.visit.findMany({
            where: inServiceWhere,
          }),
        );

        if (inServiceVisits.length > 0) {
          this.logger.log(
            `[Hourly Sweep] Auto-completing ${inServiceVisits.length} in-service visits at location ${loc.name}.`,
          );
          await withRlsBypass(this.prisma, (tx) =>
            tx.visit.updateMany({
              where: { id: { in: inServiceVisits.map((v) => v.id) } },
              data: {
                currentState: 'COMPLETED',
                completedAt: isEndOfDay ? now : startOfToday,
                updatedAt: now,
                cancelReason: 'Day Rollover Auto-Complete',
              },
            }),
          );
        }
      }

      // Fallback: any lingering stale visits across all locations older than 24h
      const oneDayAgo = new Date(Date.now() - 24 * 60 * 60 * 1000);
      await withRlsBypass(this.prisma, async (tx) => {
        const staleVisits = await tx.visit.findMany({
          where: {
            currentState: { in: ['WAITING', 'CHECKED_IN'] },
            createdAt: { lt: oneDayAgo },
          },
          select: { id: true },
        });

        if (staleVisits.length > 0) {
          await tx.visit.updateMany({
            where: { id: { in: staleVisits.map((v) => v.id) } },
            data: {
              currentState: 'NO_SHOW',
              completedAt: null,
              updatedAt: now,
              cancelReason: 'Day Rollover / Unattended (>24h Sweep)',
            },
          });
        }
      });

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

  /**
   * Finds bookings that may be due a reminder. The orchestrator makes the final
   * call: due now, not already sent for this time, and outside quiet hours.
   */
  @Cron('0 */15 * * * *')
  @SingleInstance('VisitCron.handleAppointmentReminders', 870)
  async handleAppointmentReminders() {
    if (!this.notificationOrchestrator) return;
    try {
      for (const [type, eventType] of [
        ['24h', 'APPOINTMENT_REMINDER_24H'],
        ['2h', 'APPOINTMENT_REMINDER_2H'],
      ] as const) {
        const now = Date.now();
        const due = {
          gt: new Date(now + REMINDER_WINDOWS[type].latest),
          lte: new Date(now + REMINDER_WINDOWS[type].earliest),
        };
        const include = {
          customer: { select: { name: true, phone: true, email: true } },
          service: { select: { name: true } },
          location: { select: { name: true, address: true } },
          tenant: {
            select: {
              subdomain: true,
              customPortalDomain: true,
              customPortalDomainStatus: true,
              subscriptions: { include: { plan: true } },
            },
          },
        };
        const [visits, appointments] = await withRlsBypass(
          this.prisma,
          async (tx) => [
            await tx.visit.findMany({
              where: {
                scheduledTime: due,
                currentState: { in: ['SCHEDULED', 'CREATED'] },
              },
              include,
            }),
            await tx.appointment.findMany({
              // Appointments already turned into a visit get the visit reminder.
              where: {
                scheduledStart: due,
                status: 'SCHEDULED',
                visits: { none: {} },
              },
              include,
            }),
          ],
        );

        for (const booking of [...visits, ...appointments]) {
          const { customer, tenant, location } = booking;
          if (!customer?.phone && !customer?.email) continue;
          const token = 'accessToken' in booking ? booking.accessToken : null;
          const portal = resolveTenantPortalBaseUrl(
            tenant,
            process.env.DOMAIN_BASE ||
              process.env.NEXT_PUBLIC_DOMAIN_BASE ||
              'qmova.yqbuddy.com',
          );
          try {
            await this.notificationOrchestrator.dispatch(
              booking.tenantId,
              eventType,
              {
                id: booking.id,
                accessToken: token ?? undefined,
                displayId:
                  ('displayId' in booking && booking.displayId) || undefined,
                customerName: customer.name ?? undefined,
                customerPhone: customer.phone ?? undefined,
                customerEmail: customer.email ?? undefined,
                serviceId: booking.serviceId,
                serviceName: booking.service?.name ?? undefined,
                locationId: booking.locationId,
                locationName: location?.name ?? undefined,
                locationAddress: location?.address ?? undefined,
                trackingUrl: token
                  ? `${portal}/customer/status/${token}`
                  : undefined,
              },
              {
                title: 'Booking reminder',
                message: '',
                footer: this.showsWatermark(tenant)
                  ? 'Powered by Qmova'
                  : undefined,
              },
            );
          } catch (err) {
            this.logger.error(
              `Failed to send ${type} reminder for booking ${booking.id}`,
              err,
            );
          }
        }
      }
    } catch (error) {
      this.logger.error('Error during booking reminders check:', error);
    }
  }

  private showsWatermark(tenant: {
    customPortalDomainStatus: string | null;
    subscriptions: { status: string; plan: { features: unknown } } | null;
  }): boolean {
    const sub = tenant.subscriptions;
    let features = (sub?.plan?.features || {}) as Record<string, unknown>;
    if (typeof sub?.plan?.features === 'string') {
      try {
        features = JSON.parse(sub.plan.features) as Record<string, unknown>;
      } catch {
        features = {};
      }
    }
    return !(
      sub?.status === 'TRIAL' ||
      features.customBranding === true ||
      features.whiteLabeling === true ||
      tenant.customPortalDomainStatus === 'VERIFIED'
    );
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
   * Covers:
   * 1. Scheduled appointments: now >= scheduledTime + maxOverdueMinutes
   * 2. Walk-ins / queue visits: now >= (waitingStart || checkInTime || actualArrival || createdAt) + maxOverdueMinutes
   */
  @Cron(CronExpression.EVERY_MINUTE)
  @SingleInstance('VisitCron.handleOverdueVisitsSweep', 50)
  async handleOverdueVisitsSweep() {
    try {
      const activeUnattendedStates: (
        | 'WAITING'
        | 'CHECKED_IN'
        | 'CALLED'
        | 'ON_HOLD'
        | 'PENDING_PAYMENT'
        | 'SCHEDULED'
        | 'CREATED'
      )[] = [
        'WAITING',
        'CHECKED_IN',
        'CALLED',
        'ON_HOLD',
        'PENDING_PAYMENT',
        'SCHEDULED',
        'CREATED',
      ];

      const activeVisits = await withRlsBypass(this.prisma, (tx) =>
        tx.visit.findMany({
          where: {
            currentState: { in: activeUnattendedStates },
          },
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
              },
            },
          },
          take: 300,
        }),
      );

      if (!activeVisits || activeVisits.length === 0) return;

      const now = new Date();
      const nowMs = now.getTime();

      for (const visit of activeVisits) {
        const limitMins = visit.service?.maxOverdueMinutes ?? 60;
        if (limitMins <= 0) continue; // 0 disables auto-no-show

        const limitMs = limitMins * 60 * 1000;
        let isOverdue = false;
        let reason = '';

        if (visit.scheduledTime) {
          const schedMs = new Date(visit.scheduledTime).getTime();
          if (nowMs >= schedMs + limitMs) {
            isOverdue = true;
            reason = `Auto No-Show: Appointment unattended after ${limitMins}m grace period`;
          }
        } else {
          const arrTs =
            visit.waitingStart ||
            visit.checkInTime ||
            visit.actualArrival ||
            visit.createdAt;
          if (arrTs) {
            const arrMs = new Date(arrTs).getTime();
            if (nowMs >= arrMs + limitMs) {
              isOverdue = true;
              reason = `Auto No-Show: Wait time exceeded maximum overdue limit (${limitMins}m)`;
            }
          }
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
              // One attempt only: this sweep runs every minute.
              nudgeSent = res !== null && !res.skipped;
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
              where: { id: visit.id },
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
