import { Test } from '@nestjs/testing';
import { EventEmitter2, EventEmitterModule } from '@nestjs/event-emitter';
import { JwtService } from '@nestjs/jwt';
import { RealtimeBus } from '../realtime.bus';
import {
  AppointmentClosedEvent,
  AppointmentCreatedEvent,
  AppointmentStatusChangedEvent,
  DomainEvents,
  StageRuleNotificationEvent,
  VisitCancelledEvent,
  VisitCheckedInEvent,
  VisitCompletedEvent,
} from '../domain-events';
import { QueueGateway } from '../../queue/queue.gateway';
import { RedisService } from '../../redis/redis.service';
import { PrismaService } from '../../prisma/prisma.service';
import { AppointmentBookedListener } from '../../notifications/appointment-booked.listener';
import { StageNotificationListener } from '../../notifications/stage-notification.listener';
import { NotificationOrchestratorService } from '../../notifications/notification-orchestrator.service';
import { AppointmentClosedListener } from '../../booking-rules/appointment-closed.listener';
import { BookingRulesHooksService } from '../../booking-rules/booking-rules-hooks.service';
import { AppointmentVisitListener } from '../../appointment/appointment-visit.listener';
import { AppointmentService } from '../../appointment/appointment.service';
import { VisitCancelledListener } from '../../communication/visit-cancelled.listener';
import { CommunicationService } from '../../communication/communication.service';
import { CommunicationEvent } from '../../communication/events/communication-events.enum';
import {
  WhatsappEventsListener,
  buildAppointmentStatusMessage,
} from '../../whatsapp/whatsapp-events.listener';
import { WhatsappService } from '../../whatsapp/whatsapp.service';

/**
 * Boots a real EventEmitterModule so the @OnEvent decorators are actually
 * bound, then checks each producer-side event reaches its consumer.
 */
async function build(providers: any[]) {
  const moduleRef = await Test.createTestingModule({
    imports: [EventEmitterModule.forRoot()],
    providers,
  }).compile();
  await moduleRef.init();
  return {
    moduleRef,
    emitter: moduleRef.get(EventEmitter2),
  };
}

const flush = () => new Promise((r) => setImmediate(r));

describe('domain event wiring', () => {
  describe('realtime: RealtimeBus -> QueueGateway', () => {
    async function setup() {
      const built = await build([
        RealtimeBus,
        QueueGateway,
        { provide: RedisService, useValue: {} },
        { provide: PrismaService, useValue: {} },
        { provide: JwtService, useValue: {} },
      ]);
      const gateway = built.moduleRef.get(QueueGateway);
      const emit = jest.fn();
      const to = jest.fn().mockReturnValue({ emit });
      (gateway as any).server = { to };
      return {
        ...built,
        gateway,
        bus: built.moduleRef.get(RealtimeBus),
        to,
        emit,
      };
    }

    it('delivers tenant, queue and visit broadcasts to the right socket rooms', async () => {
      const { bus, to, emit } = await setup();
      bus.broadcastTenantUpdate('t1', 'EVT_A', { a: 1 });
      bus.broadcastQueueUpdate('q1', 'EVT_B', { b: 1 });
      bus.broadcastVisitUpdate('v1', 'EVT_C', { c: 1 });

      expect(to).toHaveBeenCalledWith('tenant_t1');
      expect(to).toHaveBeenCalledWith('queue_q1');
      expect(to).toHaveBeenCalledWith('visit_v1');
      expect(emit).toHaveBeenCalledWith('EVT_A', { a: 1 });
      expect(emit).toHaveBeenCalledWith('EVT_B', { b: 1 });
      expect(emit).toHaveBeenCalledWith('EVT_C', { c: 1 });
    });

    it('never throws into the producer when the socket server is not ready', async () => {
      const { bus, gateway } = await setup();
      (gateway as any).server = undefined;
      expect(() => bus.broadcastTenantUpdate('t1', 'X', {})).not.toThrow();
      expect(() => bus.broadcastQueueUpdate('q1', 'X', {})).not.toThrow();
      expect(() => bus.broadcastVisitUpdate('v1', 'X', {})).not.toThrow();
    });
  });

  describe('AppointmentCreated -> notification orchestrator', () => {
    const appt: any = {
      id: 'abcdef12-0000',
      tenantId: 't1',
      scheduledStart: new Date('2026-01-01T10:00:00Z'),
      customer: { name: 'Ann', phone: '+1', email: 'a@x.io' },
      service: { name: 'Consult' },
    };

    it('dispatches APPOINTMENT_BOOKED', async () => {
      const dispatch = jest.fn().mockResolvedValue(undefined);
      const { emitter } = await build([
        AppointmentBookedListener,
        { provide: NotificationOrchestratorService, useValue: { dispatch } },
      ]);
      emitter.emit(
        DomainEvents.AppointmentCreated,
        new AppointmentCreatedEvent('t1', appt.id, 'l1', appt),
      );
      await flush();
      expect(dispatch).toHaveBeenCalledWith(
        't1',
        'APPOINTMENT_BOOKED',
        expect.objectContaining({ displayId: 'ABCDEF12', customerName: 'Ann' }),
        expect.objectContaining({ title: 'Appointment Confirmed: Consult' }),
      );
    });

    it('honours suppressNotification and swallows dispatch failures', async () => {
      const dispatch = jest.fn().mockRejectedValue(new Error('smtp down'));
      const { emitter } = await build([
        AppointmentBookedListener,
        { provide: NotificationOrchestratorService, useValue: { dispatch } },
      ]);
      emitter.emit(
        DomainEvents.AppointmentCreated,
        new AppointmentCreatedEvent('t1', appt.id, 'l1', appt, true),
      );
      await flush();
      expect(dispatch).not.toHaveBeenCalled();

      expect(() =>
        emitter.emit(
          DomainEvents.AppointmentCreated,
          new AppointmentCreatedEvent('t1', appt.id, 'l1', appt),
        ),
      ).not.toThrow();
      await flush();
      expect(dispatch).toHaveBeenCalledTimes(1);
    });
  });

  describe('StageRuleNotification -> notification orchestrator', () => {
    it('dispatches STAGE_TRANSITION and swallows failures', async () => {
      const dispatch = jest.fn().mockResolvedValue(undefined);
      const { emitter } = await build([
        StageNotificationListener,
        { provide: NotificationOrchestratorService, useValue: { dispatch } },
      ]);
      emitter.emit(
        DomainEvents.StageRuleNotification,
        new StageRuleNotificationEvent(
          't1',
          { id: 'v1', customerPhone: '+1', currentStageName: 'Triage' },
          'Triage Update',
          'Please proceed to Triage.',
        ),
      );
      await flush();
      expect(dispatch).toHaveBeenCalledWith(
        't1',
        'STAGE_TRANSITION',
        expect.objectContaining({ id: 'v1', currentStageName: 'Triage' }),
        {
          title: 'Triage Update',
          message: 'Please proceed to Triage.',
          skipTemplateOverride: true,
        },
      );
    });
  });

  describe('AppointmentClosed -> booking rules', () => {
    it('calls the hook with the previous status and swallows failures', async () => {
      const onAppointmentClosed = jest
        .fn()
        .mockRejectedValue(new Error('boom'));
      const { emitter } = await build([
        AppointmentClosedListener,
        {
          provide: BookingRulesHooksService,
          useValue: { onAppointmentClosed },
        },
      ]);
      const appt: any = { id: 'a1', status: 'CANCELLED' };
      expect(() =>
        emitter.emit(
          DomainEvents.AppointmentClosed,
          new AppointmentClosedEvent(appt, 'SCHEDULED'),
        ),
      ).not.toThrow();
      await flush();
      expect(onAppointmentClosed).toHaveBeenCalledWith(appt, {
        previousStatus: 'SCHEDULED',
      });
    });
  });

  describe('VisitCompleted -> appointment avg duration', () => {
    it('refreshes the average and never throws into the emitter', async () => {
      const updateAvgActualDuration = jest
        .fn()
        .mockRejectedValue(new Error('db'));
      const { emitter } = await build([
        AppointmentVisitListener,
        {
          provide: AppointmentService,
          useValue: { updateAvgActualDuration },
        },
      ]);
      expect(() =>
        emitter.emit(
          DomainEvents.VisitCompleted,
          new VisitCompletedEvent('v1', 't1', 's1'),
        ),
      ).not.toThrow();
      await flush();
      expect(updateAvgActualDuration).toHaveBeenCalledWith('s1', 't1');
    });
  });

  describe('VisitCancelled -> communication', () => {
    it('publishes QUEUE_CANCELLED with the cancellation payload', async () => {
      const publish = jest.fn().mockResolvedValue(undefined);
      const { emitter } = await build([
        VisitCancelledListener,
        { provide: CommunicationService, useValue: { publish } },
      ]);
      emitter.emit(
        DomainEvents.VisitCancelled,
        new VisitCancelledEvent(
          't1',
          'v1',
          'WAITING',
          '+1',
          'Ann',
          'Front desk',
          'Cancelled by staff',
          true,
        ),
      );
      await flush();
      expect(publish).toHaveBeenCalledWith(CommunicationEvent.QUEUE_CANCELLED, {
        tenantId: 't1',
        visitId: 'v1',
        oldState: 'WAITING',
        newState: 'CANCELLED',
        customerPhone: '+1',
        customerName: 'Ann',
        queueName: 'Front desk',
        cancelReason: 'Cancelled by staff',
        refundApplicable: true,
      });
    });

    it('omits refundApplicable when the producer did not set it and swallows failures', async () => {
      const publish = jest.fn().mockRejectedValue(new Error('queue down'));
      const { emitter } = await build([
        VisitCancelledListener,
        { provide: CommunicationService, useValue: { publish } },
      ]);
      expect(() =>
        emitter.emit(
          DomainEvents.VisitCancelled,
          new VisitCancelledEvent('t1', 'v1', 'WAITING', '+1', 'Ann', 'Q', 'r'),
        ),
      ).not.toThrow();
      await flush();
      expect(publish.mock.calls[0][1]).not.toHaveProperty('refundApplicable');
    });
  });

  describe('WhatsApp listener', () => {
    const when = new Date('2026-01-01T10:00:00Z');

    it('sends the customer message for an appointment status change', async () => {
      const sendToTenant = jest.fn().mockResolvedValue(undefined);
      const { emitter } = await build([
        WhatsappEventsListener,
        { provide: PrismaService, useValue: {} },
        { provide: WhatsappService, useValue: { sendToTenant } },
      ]);
      emitter.emit(
        DomainEvents.AppointmentStatusChanged,
        new AppointmentStatusChangedEvent(
          'CHECKED_IN',
          't1',
          'Ann',
          '+1',
          when,
          'Main',
        ),
      );
      await flush();
      expect(sendToTenant).toHaveBeenCalledWith(
        't1',
        '+1',
        'Hello Ann, you have been successfully checked in at Main. We will be with you shortly.',
        expect.objectContaining({ eventType: 'CHECKED_IN' }),
      );
    });

    it('skips customers without a phone and swallows send failures', async () => {
      const sendToTenant = jest.fn().mockRejectedValue(new Error('wa down'));
      const { emitter } = await build([
        WhatsappEventsListener,
        { provide: PrismaService, useValue: {} },
        { provide: WhatsappService, useValue: { sendToTenant } },
      ]);
      emitter.emit(
        DomainEvents.AppointmentStatusChanged,
        new AppointmentStatusChangedEvent(
          'APPROVED',
          't1',
          'Ann',
          null,
          when,
          null,
        ),
      );
      await flush();
      expect(sendToTenant).not.toHaveBeenCalled();

      expect(() =>
        emitter.emit(
          DomainEvents.AppointmentStatusChanged,
          new AppointmentStatusChangedEvent(
            'APPROVED',
            't1',
            'Ann',
            '+1',
            when,
            null,
          ),
        ),
      ).not.toThrow();
      await flush();
      expect(sendToTenant).toHaveBeenCalledTimes(1);
    });

    it('builds the receptionist check-in confirmation with position and wait', async () => {
      const sendToTenant = jest.fn().mockResolvedValue(undefined);
      const prisma: any = {
        visit: {
          findUnique: jest.fn().mockResolvedValue({
            id: 'v1',
            queueId: 'q1',
            createdAt: new Date(),
            accessToken: 'tok',
            customer: { name: 'Ann', phone: '+1' },
            service: { name: 'Consult', expectedDuration: 10 },
            location: { name: 'Main' },
            tenant: { name: 'Acme' },
          }),
          // Two people who came first, then Ann. Nobody has finished yet.
          findMany: jest.fn(({ where }: any) =>
            Promise.resolve(
              where.completedAt
                ? []
                : ['a', 'b', 'v1'].map((id, i) => ({
                    id,
                    tenantId: 't1',
                    queueId: 'q1',
                    serviceId: 's1',
                    currentState: 'WAITING',
                    createdAt: new Date(Date.now() - (3 - i) * 60_000),
                    service: { expectedDuration: 10 },
                    visitSteps: [],
                  })),
            ),
          ),
        },
      };
      const { emitter } = await build([
        WhatsappEventsListener,
        { provide: PrismaService, useValue: prisma },
        { provide: WhatsappService, useValue: { sendToTenant } },
      ]);
      emitter.emit(
        DomainEvents.VisitCheckedIn,
        new VisitCheckedInEvent('v1', 't1', 'RECEPTIONIST'),
      );
      await flush();
      expect(sendToTenant).toHaveBeenCalledTimes(1);
      const [tenantId, phone, msg] = sendToTenant.mock.calls[0];
      expect(tenantId).toBe('t1');
      expect(phone).toBe('+1');
      expect(msg).toContain('Reception confirmed your arrival at *Main*');
      expect(msg).toContain('#3');
      expect(msg).toContain('20 mins');
      expect(msg).toContain('/customer/status/tok');
    });

    it('does nothing for a visit without a phone, and swallows lookup errors', async () => {
      const sendToTenant = jest.fn();
      const prisma: any = {
        visit: {
          findUnique: jest
            .fn()
            .mockResolvedValueOnce({ customer: { phone: null } })
            .mockRejectedValueOnce(new Error('db')),
          count: jest.fn(),
        },
      };
      const { emitter } = await build([
        WhatsappEventsListener,
        { provide: PrismaService, useValue: prisma },
        { provide: WhatsappService, useValue: { sendToTenant } },
      ]);
      const evt = new VisitCheckedInEvent('v1', 't1', 'RECEPTIONIST');
      emitter.emit(DomainEvents.VisitCheckedIn, evt);
      emitter.emit(DomainEvents.VisitCheckedIn, evt);
      await flush();
      expect(sendToTenant).not.toHaveBeenCalled();
    });

    it('formats each appointment status message', () => {
      const mk = (c: any, extra: any = {}) =>
        buildAppointmentStatusMessage(
          new AppointmentStatusChangedEvent(
            c,
            't1',
            'Ann',
            '+1',
            when,
            null,
            extra.reason,
            extra.refund,
          ),
        );
      expect(mk('REJECTED', { reason: 'full' })).toContain(
        'has been declined. Reason: full.',
      );
      expect(mk('APPROVED')).toContain('accepted and is now scheduled');
      expect(mk('RESCHEDULED')).toContain('has been rescheduled to');
      expect(mk('CANCELLED', { reason: 'sick', refund: true })).toContain(
        'Reason: sick. A refund is being processed.',
      );
      expect(mk('CHECKED_IN')).toContain('checked in. We will');
    });
  });
});
