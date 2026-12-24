import { Prisma, PrismaClient } from '@prisma/client';
import { BILL_INCLUDE, billOf } from '../invoice/visit-bill';
import { phoneMatchCondition } from '../utils/phone.util';
import { branchDate, branchMoment } from '../utils/branch-time';
import { formatMoney } from '../utils/money';
import { awaitingPayment } from '../visit/awaiting-payment';
import { isCalledNow } from '../visit/called-marker';
import { queuePlace } from '../visit/queue-place';
import { stageAt } from '../visit-step/stage-doer';
import type { AppointmentService } from '../appointment/appointment.service';
import type { VisitService } from '../visit/visit.service';

const PORTAL = {
  subdomain: true,
  customPortalDomain: true,
  customPortalDomainStatus: true,
} as const;

const INCLUDE = {
  ...BILL_INCLUDE,
  tenant: { select: { taxConfig: true, ...PORTAL } },
  customer: { select: { name: true } },
  location: { select: { name: true, timezone: true } },
  visitSteps: {
    orderBy: { stepOrder: 'asc' },
    select: { name: true, status: true, stepOrder: true, templateStep: true },
  },
} satisfies Prisma.VisitInclude;

export type CustomerVisit = Prisma.VisitGetPayload<{ include: typeof INCLUDE }>;

const BOOKING = {
  service: { select: { name: true } },
  customer: { select: { name: true } },
  location: { select: { name: true, timezone: true } },
} satisfies Prisma.AppointmentInclude;

export type CustomerBooking = Prisma.AppointmentGetPayload<{
  include: typeof BOOKING;
}>;

/**
 * Bookings the team made on the Schedule page. They get a ticket only when the
 * customer checks in, so they are not among the visits.
 */
export async function bookingsOf(
  db: Pick<PrismaClient, 'appointment'>,
  tenantId: string,
  phone: string,
): Promise<CustomerBooking[]> {
  const bookings = await db.appointment.findMany({
    where: {
      tenantId,
      customer: { phone: phoneMatchCondition(phone) },
      status: { in: ['SCHEDULED', 'CONFIRMED', 'PENDING_APPROVAL'] },
      scheduledStart: { gte: new Date(Date.now() - 86_400_000) },
      visits: { none: {} },
    },
    include: BOOKING,
    orderBy: { scheduledStart: 'asc' },
    take: 20,
  });
  return bookings.filter(
    (b) => !isPastDay(b.scheduledStart, b.location.timezone),
  );
}

export const bookingLine = (b: CustomerBooking) =>
  [
    b.service.name,
    b.customer?.name,
    branchMoment(b.scheduledStart, b.location.timezone),
  ]
    .filter(Boolean)
    .join(', ');

export const isTodayAt = (at: Date | null, timezone?: string | null) =>
  Boolean(at) && branchDate(at!, timezone) === branchDate(new Date(), timezone);

const HERE = ['IN_SERVICE', 'CALLED', 'WAITING', 'CHECKED_IN'];
const BOOKED = ['SCHEDULED', 'CREATED', 'PENDING_PAYMENT'];

export const isHere = (v: { currentState: string }) =>
  HERE.includes(v.currentState);

/**
 * Everything one phone number has open: people who are here first, then
 * bookings still to come, soonest first. Families share a phone, so there can
 * be several.
 */
export async function visitsOf(
  db: Pick<PrismaClient, 'visit'>,
  tenantId: string,
  phone: string,
): Promise<CustomerVisit[]> {
  const visits = await db.visit.findMany({
    where: {
      tenantId,
      customer: { phone: phoneMatchCondition(phone) },
      OR: [
        { currentState: { in: HERE as never } },
        {
          currentState: { in: BOOKED as never },
          // The day before, so a booking of today is found in every time zone.
          scheduledTime: { gte: new Date(Date.now() - 86_400_000) },
        },
      ],
    },
    include: INCLUDE,
    take: 20,
  });
  const soon = visits.filter(
    (v) => isHere(v) || !isPastDay(v.scheduledTime, v.location?.timezone),
  );
  const when = (v: CustomerVisit) =>
    isHere(v) ? 0 : (v.scheduledTime?.getTime() ?? 0);
  return soon.sort((a, b) => when(a) - when(b));
}

const isPastDay = (at: Date | null, timezone?: string | null) =>
  Boolean(at) && branchDate(at!, timezone) < branchDate(new Date(), timezone);

export const isToday = (v: CustomerVisit) =>
  isTodayAt(v.scheduledTime, v.location?.timezone);

/** "Q009, General Consultation, Fri 25 Dec at 09:00": one line to choose by. */
export const visitLine = (v: CustomerVisit) =>
  [
    `*${v.displayId ?? 'Booking'}*`,
    v.service?.name,
    v.customer?.name,
    !isHere(v) && v.scheduledTime
      ? branchMoment(v.scheduledTime, v.location?.timezone)
      : null,
  ]
    .filter(Boolean)
    .join(', ');

/** What is still to pay, written out, or null. */
export function toPay(v: CustomerVisit): string | null {
  const bill = billOf(v);
  return bill.balanceDue > 0
    ? formatMoney(bill.balanceDue, bill.currency)
    : null;
}

export const minutesText = (minutes: number) => {
  const m = Math.max(5, Math.round(minutes / 5) * 5);
  if (m < 60) return `${m} min`;
  const rest = m % 60;
  return `${Math.floor(m / 60)} hr${rest ? ` ${rest} min` : ''}`;
};

export const aheadText = (place: {
  waitingAhead: number;
  waitMinutes: number;
}) =>
  place.waitingAhead === 0
    ? place.waitMinutes > 5
      ? `You're next, in about ${minutesText(place.waitMinutes)}.`
      : "You're next."
    : `${place.waitingAhead} ${place.waitingAhead === 1 ? 'person' : 'people'} ahead of you, about ${minutesText(place.waitMinutes)}.`;

/** Where a visit stands, in the words the ticket page uses. */
export async function whereItStands(
  db: Parameters<typeof queuePlace>[0],
  v: CustomerVisit,
): Promise<string> {
  if (awaitingPayment(v.currentState, v.metadata))
    return `Please pay ${toPay(v) ?? ''} at the front desk to finish.`.replace(
      '  ',
      ' ',
    );
  const stages = v.visitSteps.filter((s) => s.status !== 'SKIPPED');
  const stage = stageAt(stages);
  const step =
    stage && stages.length > 1
      ? ` (${stage.name}, step ${stages.indexOf(stage) + 1} of ${stages.length})`
      : '';
  if (v.currentState === 'IN_SERVICE') return `You're being helped now${step}.`;
  if (isCalledNow(v.currentState, v.metadata) || v.currentState === 'CALLED') {
    const to = (v.metadata as { calledTo?: string } | null)?.calledTo;
    return `*It's your turn.* Please go to ${to ?? 'the front desk'} now.`;
  }
  if (isHere(v)) {
    const place = await queuePlace(db, v);
    return `${aheadText(place)}${stage && stages.length > 1 ? ` For: ${stage.name}.` : ''}`;
  }
  const booked = v.scheduledTime
    ? `Booked for *${branchMoment(v.scheduledTime, v.location?.timezone)}*.`
    : 'Booked.';
  return v.currentState === 'PENDING_PAYMENT'
    ? `${booked} We are still waiting for your payment.`
    : booked;
}

type Db = Pick<PrismaClient, 'visit' | 'appointment'>;

/** Checks in every booking this phone has for today. Empty: there was none. */
export async function checkInToday(
  db: Db,
  service: Pick<VisitService, 'checkIn' | 'checkInAppointment'>,
  tenantId: string,
  phone: string,
): Promise<CustomerVisit[]> {
  const done = new Set<string>();
  for (const v of await visitsOf(db, tenantId, phone)) {
    if (isHere(v) || v.currentState === 'PENDING_PAYMENT' || !isToday(v))
      continue;
    await service.checkIn(v.id, tenantId, 'CHAT');
    done.add(v.id);
  }
  for (const b of await bookingsOf(db, tenantId, phone)) {
    if (
      b.status === 'PENDING_APPROVAL' ||
      !isTodayAt(b.scheduledStart, b.location.timezone)
    )
      continue;
    done.add((await service.checkInAppointment(b.id, tenantId, 'CHAT')).id);
  }
  if (done.size === 0) return [];
  return (await visitsOf(db, tenantId, phone)).filter((v) => done.has(v.id));
}

export interface Cancellable {
  id: string;
  line: string;
  ticket?: string | null;
  /** Money was received, so a person has to sort out the refund. */
  paid: boolean;
  isBooking?: boolean;
}

/** What this phone may still cancel: nothing that has already started. */
export async function cancellableOf(
  db: Db,
  tenantId: string,
  phone: string,
): Promise<Cancellable[]> {
  const [visits, bookings] = await Promise.all([
    visitsOf(db, tenantId, phone),
    bookingsOf(db, tenantId, phone),
  ]);
  return [
    ...visits
      .filter((v) => v.currentState !== 'IN_SERVICE')
      .map((v) => ({
        id: v.id,
        line: visitLine(v),
        ticket: v.displayId,
        paid: v.bookingPayments.some(
          (p) => p.status === 'SUCCEEDED' && p.amount > (p.refundedAmount ?? 0),
        ),
      })),
    ...bookings.map((b) => ({
      id: b.id,
      line: bookingLine(b),
      paid: b.paymentStatus === 'PAID',
      isBooking: true,
    })),
  ];
}

export async function cancelInChat(
  services: {
    visits: Pick<VisitService, 'cancelVisit'>;
    appointments: Pick<AppointmentService, 'update'>;
  },
  tenantId: string,
  item: Pick<Cancellable, 'id' | 'isBooking'>,
): Promise<void> {
  const reason = 'Cancelled by the customer on WhatsApp';
  if (item.isBooking)
    await services.appointments.update(
      item.id,
      tenantId,
      { status: 'CANCELLED', cancelReason: reason } as never,
      { inChat: true },
    );
  else
    await services.visits.cancelVisit(
      item.id,
      tenantId,
      undefined,
      'CUSTOMER',
      reason,
      { reasonCategory: 'CHAT' },
    );
}
