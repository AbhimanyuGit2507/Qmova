/**
 * What happens to stages, places and money around a visit: undoing a skip,
 * work done by the clock, no-shows, freed places and refunds.
 */
import type { NestExpressApplication } from '@nestjs/platform-express';
import { JwtService } from '@nestjs/jwt';
import { Test } from '@nestjs/testing';
import type { AppointmentStatus, Prisma, VisitState } from '@prisma/client';
import { AppModule } from '../src/app.module';
import { AppointmentService } from '../src/appointment/appointment.service';
import { BookingRulesHooksService } from '../src/booking-rules/booking-rules-hooks.service';
import { WaitlistOfferService } from '../src/booking-rules/waitlist-offer.service';
import { VisitNotificationService } from '../src/communication/visit-notification.service';
import { PrismaService } from '../src/prisma/prisma.service';
import { RedisService } from '../src/redis/redis.service';
import { TasksService } from '../src/tasks/tasks.service';
import { BookingRefundService } from '../src/tenant-payments/booking-refund.service';
import { PAYMENT_ABANDONED } from '../src/tenant-payments/confirm-paid-visit';
import { LEFT_OPEN } from '../src/tenant-payments/pay-link';
import { TenantPaymentsService } from '../src/tenant-payments/tenant-payments.service';
import { CLOSED_AFTER_HOURS, closeVisit } from '../src/visit/close-visit';
import { PublicVisitController } from '../src/visit/public-visit.controller';
import { VisitCron } from '../src/visit/visit.cron';
import { VisitLifecycleService } from '../src/visit/visit-lifecycle.service';
import { VisitStepService } from '../src/visit-step/visit-step.service';
import {
  type ConcurrencyFixture,
  seedConcurrencyTenant,
} from './support/concurrency-fixtures';
import { queuesReady } from './support/queues-ready';

const maybe = process.env.CONCURRENCY_DATABASE_URL ? describe : describe.skip;
const ago = (minutes: number) => new Date(Date.now() - minutes * 60_000);
const ahead = (hours: number) => new Date(Date.now() + hours * 3_600_000);

maybe('stages, places and money (real DB)', () => {
  let app: NestExpressApplication;
  let prisma: PrismaService;
  let fx: ConcurrencyFixture;
  let customerId: string;

  const visit = (
    currentState: VisitState,
    more: Partial<Prisma.VisitUncheckedCreateInput> = {},
  ) =>
    prisma.visit.create({
      data: {
        tenantId: fx.tenantId,
        locationId: fx.locationId,
        serviceId: fx.flowServiceId,
        queueId: fx.flowQueueId,
        customerId,
        currentState,
        ...more,
      },
    });
  const withStages = async (
    state: VisitState,
    more: Partial<Prisma.VisitUncheckedCreateInput> = {},
  ) => {
    const v = await visit(state, more);
    await app
      .get(VisitStepService)
      .instantiateStepsForVisit(fx.tenantId, v.id, v.serviceId, {});
    return v;
  };
  const stages = (visitId: string) =>
    prisma.visitStep.findMany({
      where: { visitId },
      orderBy: { stepOrder: 'asc' },
    });
  const booking = (status: AppointmentStatus, start = ahead(3)) =>
    prisma.appointment.create({
      data: {
        tenantId: fx.tenantId,
        locationId: fx.locationId,
        serviceId: fx.apptServiceId,
        customerId,
        scheduledStart: start,
        scheduledEnd: new Date(+start + 30 * 60_000),
        status,
      },
    });
  const payment = (
    visitId: string,
    more: Partial<Prisma.BookingPaymentUncheckedCreateInput> = {},
  ) =>
    prisma.bookingPayment.create({
      data: {
        tenantId: fx.tenantId,
        visitId,
        amount: 10_000,
        platformFeeAmount: 0,
        tenantNetAmount: 10_000,
        status: 'SUCCEEDED',
        method: 'CASH',
        ...more,
      },
    });

  beforeAll(async () => {
    const mod = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();
    app = mod.createNestApplication<NestExpressApplication>();
    await app.init();
    prisma = app.get(PrismaService);
    fx = await seedConcurrencyTenant(prisma, app.get(JwtService));
    customerId = (
      await prisma.customer.create({
        data: { tenantId: fx.tenantId, name: 'Rita', phone: '+27820000009' },
      })
    ).id;
  }, 60_000);

  afterAll(async () => {
    await queuesReady(app);
    await app.close();
  });

  it('goes on to the next stage after a skip was undone', async () => {
    const steps = app.get(VisitStepService);
    const v = await withStages('IN_SERVICE');
    const [one, two] = await stages(v.id);
    await steps.activateStep(fx.tenantId, one.id, 'SYSTEM');
    await steps.skipStep(fx.tenantId, one.id, 'SYSTEM');
    await steps.revertStep(fx.tenantId, one.id, 'SYSTEM');
    expect((await stages(v.id)).map((s) => s.status)).toEqual([
      'ACTIVE',
      'PENDING',
    ]);
    await steps.advanceStep(fx.tenantId, one.id, 'SYSTEM', {
      outcome: 'SUCCESS',
    });
    const [, next] = await stages(v.id);
    expect(next.id).toBe(two.id);
    expect(['ACTIVE', 'QUEUED']).toContain(next.status);
  });

  it('moves stages by the clock only while the visit is under way', async () => {
    const past = { status: 'DEFERRED' as const, deferredUntil: ago(5) };
    const make = async (state: VisitState, data: object) => {
      const v = await withStages(state);
      const [, second] = await stages(v.id);
      await prisma.visitStep.update({ where: { id: second.id }, data });
      return second.id;
    };
    const status = async (id: string) =>
      (await prisma.visitStep.findUniqueOrThrow({ where: { id } })).status;
    const still = ['SCHEDULED', 'CANCELLED', 'NO_SHOW', 'MISSED'] as const;

    const deferred = await Promise.all(still.map((s) => make(s, past)));
    const due = await make('IN_SERVICE', past);
    const expiry = { status: 'PENDING', expiresAt: ago(5) };
    const expired = await Promise.all(still.map((s) => make(s, expiry)));
    const over = await make('IN_SERVICE', expiry);

    // The turn of an earlier run may still be held.
    await app
      .get(RedisService)
      .client.del('lock:cron:handleExpiredStepsCleanup');
    await app.get(VisitCron).handleDeferredSteps();
    await app.get(TasksService).handleExpiredStepsCleanup();

    for (const id of deferred) expect(await status(id)).toBe('DEFERRED');
    expect(await status(due)).toBe('PENDING');
    for (const id of expired) expect(await status(id)).toBe('PENDING');
    expect(await status(over)).toBe('SKIPPED');
  });

  it('marks the booking too when staff mark a no-show', async () => {
    const appt = await booking('CONFIRMED', ago(30));
    const v = await visit('SCHEDULED', {
      appointmentId: appt.id,
      scheduledTime: appt.scheduledStart,
    });
    await app.get(VisitLifecycleService).markNoShow(v.id, fx.tenantId);
    expect(
      await prisma.appointment.findUniqueOrThrow({ where: { id: appt.id } }),
    ).toMatchObject({ status: 'NO_SHOW' });
  });

  it('charges no late fee for a booking that was never paid for', async () => {
    await prisma.cancellationPolicy.create({
      data: {
        tenantId: fx.tenantId,
        freeCancelWindowHours: 24,
        lateCancelFeeType: 'FIXED',
        lateCancelFeeValue: 5_000,
        noShowFeeType: 'FIXED',
        noShowFeeValue: 5_000,
      },
    });
    const left = await booking('CANCELLED');
    await visit('CANCELLED', {
      appointmentId: left.id,
      cancelReason: PAYMENT_ABANDONED,
    });
    // Came, and was still on the board when the branch had closed.
    const notServed = await booking('CHECKED_IN', ago(300));
    const here = await visit('WAITING', { appointmentId: notServed.id });
    await prisma.$transaction((tx) =>
      closeVisit(tx, here, 'NO_SHOW', {
        data: { cancelReason: CLOSED_AFTER_HOURS },
        keepBooking: true,
      }),
    );
    const late = await booking('CANCELLED');
    await visit('CANCELLED', { appointmentId: late.id });
    await app.get(BookingRulesHooksService).reconcileRecentlyClosed();
    const fees = await prisma.bookingCharge.findMany({
      where: { appointmentId: { in: [left.id, notServed.id, late.id] } },
      select: { appointmentId: true },
    });
    expect(fees.map((f) => f.appointmentId)).toEqual([late.id]);
  });

  it('offers a freed place to one person at a time', async () => {
    const waiting = await Promise.all(
      ['One', 'Two', 'Three'].map((name, i) =>
        prisma.customer.create({
          data: { tenantId: fx.tenantId, name, phone: `+2782000010${i}` },
        }),
      ),
    );
    const freed = await booking('CANCELLED', ahead(50));
    for (const c of waiting)
      await prisma.waitlistEntry.create({
        data: {
          tenantId: fx.tenantId,
          customerId: c.id,
          serviceId: fx.apptServiceId,
          locationId: fx.locationId,
        },
      });
    const slot = {
      tenantId: fx.tenantId,
      sourceAppointmentId: freed.id,
      serviceId: fx.apptServiceId,
      locationId: fx.locationId,
      staffId: null,
      start: freed.scheduledStart,
      end: freed.scheduledEnd,
    };
    const offers = app.get(WaitlistOfferService);
    const made = await Promise.all(
      [1, 2, 3].map(() => offers.offerFreedSlot(slot)),
    );
    expect(made.filter(Boolean)).toHaveLength(1);
    expect(await offers.offerFreedSlot(slot)).toBeNull();
  });

  it('keeps a booking while other money for it is held', async () => {
    const refunds = app.get(BookingRefundService);
    const v = await visit('SCHEDULED');
    const first = await payment(v.id);
    const second = await payment(v.id);
    const state = async () =>
      (await prisma.visit.findUniqueOrThrow({ where: { id: v.id } }))
        .currentState;
    await refunds.refund(fx.tenantId, first.id, {});
    expect(await state()).toBe('SCHEDULED');
    await refunds.refund(fx.tenantId, second.id, {});
    expect(await state()).toBe('CANCELLED');
  });

  it('keeps a pay link working after a quarter of an hour', async () => {
    const v = await visit('IN_SERVICE');
    const open = await payment(v.id, {
      status: 'PENDING',
      method: 'STRIPE_LINK',
      createdAt: ago(20),
    });
    await app.get(VisitCron).handlePendingPaymentExpiration();
    expect(
      await prisma.bookingPayment.findUniqueOrThrow({ where: { id: open.id } }),
    ).toMatchObject({ status: 'CANCELLED', refundReason: LEFT_OPEN });
    const shown = await app
      .get(TenantPaymentsService)
      .getPublicPayment(open.id);
    expect(shown.isPayable).toBe(true);
  });

  describe('ending a visit', () => {
    const end = (
      v: Parameters<typeof closeVisit>[1],
      to: Parameters<typeof closeVisit>[2],
      opts?: Parameters<typeof closeVisit>[3],
    ) => prisma.$transaction((tx) => closeVisit(tx, v, to, opts));
    const events = (visitId: string) =>
      prisma.outboxEvent.findMany({
        where: {
          payload: { path: ['visitId'], equals: visitId },
          type: { in: ['VISIT_COMPLETED', 'VISIT_CANCELLED', 'VISIT_MISSED'] },
        },
      });

    it.each([
      ['COMPLETED', 'COMPLETED', false],
      ['CANCELLED', 'CANCELLED', false],
      ['NO_SHOW', 'NO_SHOW', true],
      ['MISSED', 'MISSED', true],
    ] as const)(
      '%s leaves the booking %s and the stages in step',
      async (to, bookingAfter, canComeBack) => {
        const b = await booking('SCHEDULED');
        const v = await withStages('WAITING', { appointmentId: b.id });
        expect(await end(v, to)).toBe(true);
        const after = await prisma.visit.findUniqueOrThrow({
          where: { id: v.id },
        });
        expect(after.currentState).toBe(to);
        expect(after.completedAt).not.toBeNull();
        const open = (await stages(v.id)).filter(
          (s) => !['DONE', 'SKIPPED'].includes(s.status),
        );
        expect(open.length > 0).toBe(canComeBack);
        const booked = await prisma.appointment.findUniqueOrThrow({
          where: { id: b.id },
        });
        expect(booked.status).toBe(bookingAfter);
      },
    );

    it('one of two people who end it at the same moment wins, and says it once', async () => {
      const b = await booking('SCHEDULED');
      const v = await withStages('WAITING', { appointmentId: b.id });
      const won = await Promise.all([
        end(v, 'CANCELLED'),
        end(v, 'NO_SHOW'),
        end(v, 'COMPLETED'),
        end(v, 'CANCELLED'),
      ]);
      expect(won.filter(Boolean)).toHaveLength(1);
      expect(await events(v.id)).toHaveLength(1);
      // It is over now, whoever asks next.
      const now = await prisma.visit.findUniqueOrThrow({ where: { id: v.id } });
      if (['CANCELLED', 'COMPLETED'].includes(now.currentState))
        expect(await end(now, 'NO_SHOW')).toBe(false);
    });

    it('writes nothing for another business', async () => {
      const v = await visit('WAITING');
      expect(await end({ ...v, tenantId: 'someone-else' }, 'CANCELLED')).toBe(
        false,
      );
      expect(
        (await prisma.visit.findUniqueOrThrow({ where: { id: v.id } }))
          .currentState,
      ).toBe('WAITING');
    });
  });

  describe('a payment asked for at a stage', () => {
    const owner = () => ({ id: 'u1', tenantId: fx.tenantId, role: 'OWNER' });
    const payments = () => app.get(TenantPaymentsService);
    const price = (basePrice: number) =>
      prisma.service.update({
        where: { id: fx.flowServiceId },
        data: { basePrice },
      });
    const askedFor = async (visitId: string) =>
      (await payments().listRequests(owner() as never)).filter(
        (r) => r.visitId === visitId,
      );
    beforeAll(() => price(30_000));
    afterAll(() => price(0));

    const atStage = async () => {
      const v = await withStages('IN_SERVICE');
      const [stage] = await stages(v.id);
      await payments().payLink(owner() as never, v.id, stage.id);
      return v;
    };

    it('asks for what is still owed, and is settled once the whole visit is paid', async () => {
      const v = await atStage();
      expect(await askedFor(v.id)).toMatchObject([{ amount: 30_000 }]);
      const pay = (amount: number) =>
        payments().recordManualPayment(fx.tenantId, v.id, amount, 'CASH');
      await pay(10_000);
      expect(await askedFor(v.id)).toMatchObject([{ amount: 20_000 }]);
      await pay(20_000);
      expect(await askedFor(v.id)).toEqual([]);
      const row = await prisma.paymentRequest.findFirstOrThrow({
        where: { visitId: v.id },
      });
      expect(row.paidAt).not.toBeNull();
    });

    it('is settled by the money promised for the counter', async () => {
      const v = await atStage();
      await payment(v.id, { status: 'PENDING_COUNTER', amount: 30_000 });
      await app
        .get(VisitStepService)
        .recordCounterPayment(fx.tenantId, v.id, 'u1', {});
      const row = await prisma.paymentRequest.findFirstOrThrow({
        where: { visitId: v.id },
      });
      expect(row.paidAt).not.toBeNull();
    });

    it('makes no link where nobody can pay online', async () => {
      const v = await withStages('IN_SERVICE');
      const [stage] = await stages(v.id);
      await prisma.visitStep.update({
        where: { id: stage.id },
        data: { type: 'PAYMENT', status: 'ACTIVE' },
      });
      await app.get(VisitNotificationService).notify('STEP_ACTIVATED', {
        visitId: v.id,
        tenantId: fx.tenantId,
        visitStepId: stage.id,
      });
      expect(
        await prisma.paymentRequest.count({ where: { visitId: v.id } }),
      ).toBe(0);
    });
  });

  it('tells nobody twice that they were missed', async () => {
    const b = await booking('CHECKED_IN', ago(300));
    const v = await visit('NO_SHOW', {
      appointmentId: b.id,
      cancelReason: CLOSED_AFTER_HOURS,
    });
    await app
      .get(AppointmentService)
      .update(b.id, fx.tenantId, { status: 'NO_SHOW' } as never);
    expect(
      await prisma.visit.findUniqueOrThrow({ where: { id: v.id } }),
    ).toMatchObject({
      currentState: 'NO_SHOW',
      cancelReason: CLOSED_AFTER_HOURS,
    });
    expect(
      await prisma.outboxEvent.count({
        where: {
          type: 'VISIT_MISSED',
          payload: { path: ['visitId'], equals: v.id },
        },
      }),
    ).toBe(0);
  });

  it('gives an unpaid booking its time back at the counter only while it is free', async () => {
    const start = ahead(75);
    const abandoned = async () => {
      const b = await booking('CANCELLED', start);
      return visit('CANCELLED', {
        serviceId: fx.apptServiceId,
        queueId: null,
        appointmentId: b.id,
        scheduledTime: start,
        cancelReason: PAYMENT_ABANDONED,
        metadata: { otpVerified: true },
      });
    };
    const [first, second] = [await abandoned(), await abandoned()];
    const atCounter = (v: { accessToken: string }) =>
      app
        .get(PublicVisitController)
        .confirmCounterPayment({ tokens: [v.accessToken] } as never);
    expect((await atCounter(first)).count).toBe(1);
    await expect(atCounter(second)).rejects.toThrow(/no longer available/);
    const state = async (v: { id: string }) =>
      prisma.visit.findUniqueOrThrow({
        where: { id: v.id },
        select: {
          currentState: true,
          appointment: { select: { status: true } },
        },
      });
    expect(await state(first)).toEqual({
      currentState: 'SCHEDULED',
      appointment: { status: 'SCHEDULED' },
    });
    expect(await state(second)).toEqual({
      currentState: 'CANCELLED',
      appointment: { status: 'CANCELLED' },
    });
  });
});
