import { Injectable, Logger } from '@nestjs/common';
import { OnEvent } from '@nestjs/event-emitter';
import { formatInTimeZone } from 'date-fns-tz';
import { validZone } from '../analytics/weekly-report.service';
import { isHealthcareBusiness } from '../common/privacy.util';
import { isLowCsat } from '../communication/csat-recovery';
import {
  AppointmentStatusChangedEvent,
  DomainEvents,
  VisitChangedEvent,
  VisitRatedEvent,
  WaitTooLongEvent,
} from '../events/domain-events';
import { PrismaService } from '../prisma/prisma.service';
import { TeamAlertsService } from './team-alerts.service';

const DESK = '/dashboard/service-desk';
const SCHEDULE = '/dashboard/appointments';

/** Turns what happens in a business into alerts. Never throws at the producer. */
@Injectable()
export class TeamAlertsListener {
  private readonly logger = new Logger(TeamAlertsListener.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly alerts: TeamAlertsService,
  ) {}

  private async safely(what: string, run: () => Promise<unknown>) {
    try {
      await run();
    } catch (e) {
      this.logger.error(`${what}: ${(e as Error).message}`);
    }
  }

  private async load(tenantId: string | null, visitId: string) {
    const visit = await this.prisma.visit.findFirst({
      where: { id: visitId, ...(tenantId ? { tenantId } : {}) },
      select: {
        id: true,
        tenantId: true,
        locationId: true,
        assignedStaffId: true,
        currentState: true,
        scheduledTime: true,
        displayId: true,
        rating: true,
        feedbackText: true,
        cancelReason: true,
        cancelledBy: true,
        customer: { select: { name: true } },
        service: { select: { name: true } },
        location: { select: { name: true, timezone: true } },
        appointment: { select: { staffId: true } },
        tenant: { select: { strictPrivacyMode: true, businessType: true } },
      },
    });
    if (!visit) return null;
    // An inbox is less private than the dashboard: a clinic's emails name the
    // ticket, not the patient or the treatment.
    const quiet =
      visit.tenant.strictPrivacyMode ||
      isHealthcareBusiness(visit.tenant.businessType);
    const ticket = visit.displayId ? `Ticket ${visit.displayId}` : 'A customer';
    const name = visit.customer?.name?.trim();
    const who =
      quiet || !name || name === 'Walk-in'
        ? ticket
        : `${name}${visit.displayId ? ` (${visit.displayId})` : ''}`;
    const where = [quiet ? '' : visit.service.name, visit.location.name]
      .filter(Boolean)
      .join(', ');
    const zone = validZone(visit.location.timezone);
    const when = visit.scheduledTime
      ? formatInTimeZone(visit.scheduledTime, zone, "EEEE d MMMM 'at' HH:mm")
      : null;
    return {
      visit,
      quiet,
      who,
      where,
      when,
      base: {
        visitId: visit.id,
        tenantId: visit.tenantId,
        locationId: visit.locationId,
        staffId: visit.assignedStaffId ?? visit.appointment?.staffId ?? null,
      },
    };
  }

  @OnEvent(DomainEvents.WaitTooLong)
  waitTooLong(e: WaitTooLongEvent) {
    return this.safely('Wait alert', async () => {
      const v = await this.load(e.tenantId, e.visitId);
      if (!v) return;
      const late = e.level === 'BREACHED';
      await this.alerts.raise({
        ...v.base,
        kind: late ? 'waitTooLong' : 'waitWarning',
        key: `${e.visitId}:${e.repeat}`,
        title: `${v.who} ${e.repeat ? 'is still waiting after' : 'has waited'} ${e.minutes} minutes`,
        body: late
          ? `${v.where}. Help them now, or tell them how long it will take.`
          : `${v.where}. This is getting long.`,
        path: DESK,
      });
    });
  }

  @OnEvent(DomainEvents.VisitChanged)
  visitChanged(e: VisitChangedEvent) {
    if (
      !['VISIT_CREATED', 'VISIT_CANCELLED', 'VISIT_MISSED'].includes(e.type) ||
      e.payload.quiet
    )
      return;
    return this.safely('Visit alert', async () => {
      const v = await this.load(e.tenantId, e.visitId);
      if (!v) return;
      if (e.type === 'VISIT_CREATED') {
        // What the team typed in themselves is no news to them.
        if (e.payload.by !== 'CUSTOMER') return;
        await this.alerts.raise({
          ...v.base,
          kind: v.when ? 'newBooking' : 'joinedLine',
          key: e.visitId,
          title: v.when ? `New booking: ${v.who}` : `${v.who} joined the line`,
          body: v.when ? `${v.when}, ${v.where}.` : `${v.where}.`,
          path: v.when ? SCHEDULE : DESK,
        });
        return;
      }
      if (e.type === 'VISIT_MISSED') {
        if (v.visit.currentState !== 'NO_SHOW') return;
        await this.alerts.raise({
          ...v.base,
          kind: 'noShow',
          key: e.visitId,
          title: `${v.who} did not show up`,
          body: v.when ? `Booked for ${v.when}, ${v.where}.` : `${v.where}.`,
          path: SCHEDULE,
        });
        return;
      }
      if ((e.payload.cancelledBy ?? v.visit.cancelledBy) !== 'CUSTOMER') return;
      const reason = v.quiet ? '' : v.visit.cancelReason?.trim().slice(0, 200);
      await this.alerts.raise({
        ...v.base,
        kind: 'bookingCancelled',
        key: e.visitId,
        title: v.when ? `${v.who} cancelled` : `${v.who} left the line`,
        body: `${v.when ? `${v.when}, ` : ''}${v.where}.${reason ? ` They said: ${reason}` : ''}`,
        path: SCHEDULE,
      });
      if (e.payload.refundRequested)
        await this.alerts.raise({
          ...v.base,
          kind: 'refundAsked',
          key: e.visitId,
          title: `${v.who} cancelled after paying`,
          body: 'Decide whether to give the money back, and tell them.',
          path: '/dashboard/payments',
        });
    });
  }

  @OnEvent(DomainEvents.AppointmentStatusChanged)
  moved(e: AppointmentStatusChangedEvent) {
    // Customers move the visit on their own page; the team moves appointments.
    const visitId = e.booking.visitId;
    if (e.change !== 'RESCHEDULED' || !visitId) return;
    return this.safely('Moved booking alert', async () => {
      const v = await this.load(null, visitId);
      if (!v?.when) return;
      await this.alerts.raise({
        ...v.base,
        kind: 'bookingMoved',
        key: `${visitId}:${v.visit.scheduledTime!.getTime()}`,
        title: `${v.who} moved their booking`,
        body: `The new time is ${v.when}, ${v.where}.`,
        path: SCHEDULE,
      });
    });
  }

  @OnEvent(DomainEvents.VisitRated)
  rated(e: VisitRatedEvent) {
    return this.safely('Rating alert', async () => {
      const v = await this.load(e.tenantId, e.visitId);
      const rating = v?.visit.rating;
      if (!v || !rating || !isLowCsat(rating)) return;
      const words = v.quiet ? '' : v.visit.feedbackText?.trim().slice(0, 500);
      await this.alerts.raise({
        ...v.base,
        kind: 'lowRating',
        key: e.visitId,
        title: `${v.who} gave ${rating} out of 5`,
        body: `${v.where}.${words ? ` They wrote: “${words}”` : ''}`,
        path: '/dashboard/inbox',
      });
    });
  }
}
