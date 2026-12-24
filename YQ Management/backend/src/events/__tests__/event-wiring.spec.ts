import { Test } from '@nestjs/testing';
import { EventEmitter2, EventEmitterModule } from '@nestjs/event-emitter';
import { JwtService } from '@nestjs/jwt';
import { RealtimeBus } from '../realtime.bus';
import {
  AppointmentClosedEvent,
  AppointmentCreatedEvent,
  AppointmentStatusChangedEvent,
  DomainEvents,
  VisitCompletedEvent,
} from '../domain-events';
import { QueueGateway } from '../../queue/queue.gateway';
import { RedisService } from '../../redis/redis.service';
import { PrismaService } from '../../prisma/prisma.service';
import { BookingMessagesListener } from '../../notifications/booking-messages.listener';
import { NotificationOrchestratorService } from '../../notifications/notification-orchestrator.service';
import { AppointmentClosedListener } from '../../booking-rules/appointment-closed.listener';
import { BookingRulesHooksService } from '../../booking-rules/booking-rules-hooks.service';
import { AppointmentVisitListener } from '../../appointment/appointment-visit.listener';
import { AppointmentService } from '../../appointment/appointment.service';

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

  describe('bookings -> messages to the customer', () => {
    const row = {
      tenantId: 't1',
      serviceId: 's1',
      locationId: 'l1',
      customer: { name: 'Ann', phone: '+1', email: 'a@x.io' },
      service: { name: 'Consult' },
      staff: { name: 'Dr Dube' },
      location: { name: 'Main', address: '1 Road', timezone: 'UTC' },
      tenant: { subdomain: 'acme' },
      scheduledStart: new Date('2026-01-01T10:00:00Z'),
      scheduledEnd: new Date('2026-01-01T10:45:00Z'),
      visits: [] as object[],
    };
    const setup = (dispatch: jest.Mock, booking: object | null = row) =>
      build([
        BookingMessagesListener,
        { provide: NotificationOrchestratorService, useValue: { dispatch } },
        {
          provide: PrismaService,
          useValue: {
            appointment: { findUnique: jest.fn().mockResolvedValue(booking) },
          },
        },
      ]);
    const created = (status: string, suppress = false) =>
      new AppointmentCreatedEvent(
        't1',
        'a1',
        'l1',
        { ...row, id: 'a1', status },
        suppress,
      );

    it('confirms a booking with who, where and until when', async () => {
      const dispatch = jest.fn().mockResolvedValue(undefined);
      const { emitter } = await setup(dispatch);
      emitter.emit(DomainEvents.AppointmentCreated, created('SCHEDULED'));
      await flush();
      expect(dispatch).toHaveBeenCalledWith(
        't1',
        'APPOINTMENT_BOOKED',
        expect.objectContaining({
          customerName: 'Ann',
          staffName: 'Dr Dube',
          locationAddress: '1 Road',
          scheduledEnd: row.scheduledEnd,
        }),
        {},
      );
    });

    it('does not call a request a booking', async () => {
      const dispatch = jest.fn().mockResolvedValue(undefined);
      const { emitter } = await setup(dispatch);
      emitter.emit(
        DomainEvents.AppointmentCreated,
        created('PENDING_APPROVAL'),
      );
      await flush();
      expect(dispatch.mock.calls[0][3].title).toBe('We have your request');
    });

    it.each([
      ['APPROVED', 'APPOINTMENT_BOOKED'],
      ['RESCHEDULED', 'APPOINTMENT_RESCHEDULED'],
      ['REJECTED', 'VISIT_CANCELLED'],
      ['CANCELLED', 'VISIT_CANCELLED'],
    ] as const)('%s sends %s', async (change, event) => {
      const dispatch = jest.fn().mockResolvedValue(undefined);
      const { emitter } = await setup(dispatch);
      emitter.emit(
        DomainEvents.AppointmentStatusChanged,
        new AppointmentStatusChangedEvent(
          change,
          { appointmentId: 'a1' },
          'We are closed that day',
          true,
        ),
      );
      await flush();
      expect(dispatch.mock.calls[0][1]).toBe(event);
      if (change === 'CANCELLED')
        expect(dispatch.mock.calls[0][3].note).toBe(
          'Reason: We are closed that day\nYour payment will be refunded.',
        );
    });

    it('stays quiet when asked to or with nobody to tell, and never throws', async () => {
      const dispatch = jest.fn().mockRejectedValue(new Error('smtp down'));
      const { emitter } = await setup(dispatch);
      emitter.emit(DomainEvents.AppointmentCreated, created('SCHEDULED', true));
      await flush();
      expect(dispatch).not.toHaveBeenCalled();

      emitter.emit(DomainEvents.AppointmentCreated, created('SCHEDULED'));
      await flush();
      expect(dispatch).toHaveBeenCalledTimes(1);

      const nobody = await setup(dispatch, {
        ...row,
        customer: { name: 'Ann', phone: null, email: null },
      });
      nobody.emitter.emit(
        DomainEvents.AppointmentCreated,
        created('SCHEDULED'),
      );
      await flush();
      expect(dispatch).toHaveBeenCalledTimes(1);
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
});
