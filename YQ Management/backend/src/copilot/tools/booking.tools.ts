import { z } from 'zod';
import type { AppointmentStatus } from '@prisma/client';
import type { PrismaService } from '../../prisma/prisma.service';
import type { ServiceService } from '../../service/service.service';
import type { CustomerService } from '../../customer/customer.service';
import type { CopilotCaller } from '../copilot-access';
import type { DraftsService } from '../drafts/drafts.service';
import { clockIn, maskPhone, momentIn } from './records.tools';

const day = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Use YYYY-MM-DD.');
const clock = z.string().regex(/^\d{2}:\d{2}$/, 'Use HH:MM, 24-hour.');
const id = z.string().min(1);

export const FindBookingTimesSchema = z.object({
  serviceId: id,
  date: day,
  staffId: id.optional(),
});

export const FindCustomerSchema = z.object({ query: z.string().min(3) });

export const StageBookingSchema = z
  .object({
    serviceId: id,
    locationId: id.optional(),
    date: day,
    time: clock,
    staffId: id.optional(),
    customerId: id.optional(),
    customerName: z.string().trim().min(1).max(120).optional(),
    phone: z.string().max(32).optional(),
    email: z.string().email().optional(),
    notes: z.string().max(1000).optional(),
  })
  .refine((b) => b.customerId || b.customerName, {
    message: 'Ask who the booking is for.',
  });

export const StageBookingChangeSchema = z.discriminatedUnion('action', [
  z.object({
    action: z.literal('move'),
    appointmentId: id,
    date: day,
    time: clock,
    staffId: id.optional(),
  }),
  z.object({
    action: z.literal('cancel'),
    appointmentId: id,
    reason: z.string().max(500).optional(),
  }),
]);

/** Bookings that have not started and are still going ahead. */
export const OPEN_BOOKING: AppointmentStatus[] = [
  'SCHEDULED',
  'CONFIRMED',
  'PENDING_APPROVAL',
];

export const bookingToolDeclarations = [
  {
    name: 'find_booking_times',
    description:
      'Free times to book one service on one day, on the clock of its branch. Call it before proposing a booking or a new time.',
    parameters: {
      type: 'OBJECT',
      properties: {
        serviceId: { type: 'STRING' },
        date: { type: 'STRING', description: 'YYYY-MM-DD' },
        staffId: {
          type: 'STRING',
          description: 'Only when a certain person is asked for',
        },
      },
      required: ['serviceId', 'date'],
    },
  },
  {
    name: 'find_customer',
    description:
      'Find a customer on file by name or phone number, to book for them. Use the id it returns.',
    parameters: {
      type: 'OBJECT',
      properties: { query: { type: 'STRING' } },
      required: ['query'],
    },
  },
  {
    name: 'stage_booking',
    description:
      'Propose a new booking. Nothing is booked until the person presses Confirm. Give customerId, or the name of a new customer with a phone number or email if known.',
    parameters: {
      type: 'OBJECT',
      properties: {
        serviceId: { type: 'STRING' },
        locationId: {
          type: 'STRING',
          description: 'Only for a service offered at every branch',
        },
        date: { type: 'STRING', description: 'YYYY-MM-DD' },
        time: { type: 'STRING', description: 'HH:MM at the branch, 24-hour' },
        staffId: { type: 'STRING' },
        customerId: { type: 'STRING' },
        customerName: { type: 'STRING' },
        phone: { type: 'STRING' },
        email: { type: 'STRING' },
        notes: { type: 'STRING' },
      },
      required: ['serviceId', 'date', 'time'],
    },
  },
  {
    name: 'stage_booking_change',
    description:
      'Propose to move or cancel a booking found with query_appointments. Nothing changes until the person presses Confirm.',
    parameters: {
      type: 'OBJECT',
      properties: {
        appointmentId: { type: 'STRING' },
        action: { type: 'STRING', enum: ['move', 'cancel'] },
        date: { type: 'STRING', description: 'YYYY-MM-DD, to move' },
        time: { type: 'STRING', description: 'HH:MM, to move' },
        staffId: { type: 'STRING' },
        reason: { type: 'STRING', description: 'Why it is cancelled' },
      },
      required: ['appointmentId', 'action'],
    },
  },
];

const line = (label: string, before: string | null, after: string | null) => ({
  field: label.toLowerCase(),
  humanLabel: label,
  before,
  after,
});

type CustomerMatch = {
  id: string;
  name: string;
  phone: string | null;
  visitCount: number;
};

interface Asker {
  tenantId: string;
  userId: string;
  threadId: string;
  caller: CopilotCaller;
}

/**
 * Bookings through the assistant. Proposals only: confirming one goes through
 * AppointmentService, so it follows every rule of a booking made by hand.
 */
export class BookingTools {
  constructor(
    private readonly prisma: PrismaService,
    private readonly drafts: DraftsService,
    private readonly services: ServiceService,
    private readonly customers: CustomerService,
  ) {}

  private async service(tenantId: string, serviceId: string) {
    const service = await this.prisma.service.findFirst({
      where: { id: serviceId, tenantId, isArchived: false },
      include: {
        location: { select: { id: true, name: true, timezone: true } },
      },
    });
    if (!service) throw new Error('No service with this id.');
    return service;
  }

  private async person(
    tenantId: string,
    staffId: string | undefined,
    serviceId: string,
    locationId: string,
  ) {
    if (!staffId) return null;
    const staff = await this.prisma.staff.findFirst({
      where: { id: staffId, tenantId },
      select: {
        id: true,
        name: true,
        locationId: true,
        services: { select: { id: true } },
      },
    });
    if (!staff) throw new Error('No team member with this id.');
    if (staff.locationId && staff.locationId !== locationId)
      throw new Error(`${staff.name} works at another branch.`);
    if (
      staff.services.length &&
      !staff.services.some((s) => s.id === serviceId)
    )
      throw new Error(`${staff.name} does not do this service.`);
    return staff;
  }

  async findTimes(
    tenantId: string,
    args: z.infer<typeof FindBookingTimesSchema>,
  ) {
    const service = await this.service(tenantId, args.serviceId);
    const slots = await this.services.getAvailableSlots(
      service.id,
      args.date,
      args.staffId,
    );
    const free = slots.filter((s) => s.available).map((s) => s.localTime);
    return {
      service: service.name,
      branch: service.location?.name ?? 'every branch',
      date: args.date,
      timezone: service.location?.timezone ?? 'UTC',
      freeTimes: free,
      ...(free.length ? {} : { note: 'Nothing free that day. Try another.' }),
    };
  }

  async findCustomer(
    { tenantId, caller }: Pick<Asker, 'tenantId' | 'caller'>,
    { query }: z.infer<typeof FindCustomerSchema>,
  ) {
    const people = await this.customers.lookup(
      tenantId,
      query.slice(0, 80),
      caller.scope.all ? undefined : caller.scope.locationIds,
    );
    return {
      customers: people.map((p: CustomerMatch) => ({
        customerId: p.id,
        name: p.name,
        phone: maskPhone(p.phone),
        visits: p.visitCount,
      })),
    };
  }

  /** The moment asked for, once it is clear the service is free then. */
  private async freeAt(
    serviceId: string,
    timezone: string,
    at: { date: string; time: string; staffId?: string },
    own?: { scheduledStart: Date; scheduledEnd: Date },
  ) {
    const start = momentIn(`${at.date}T${at.time}`, timezone, 'start');
    const slots = await this.services.getAvailableSlots(
      serviceId,
      at.date,
      at.staffId,
    );
    const free = slots.filter((s) => s.available);
    // A booking moved by a few minutes meets itself; saving looks past that.
    const meetsItself =
      own &&
      start < own.scheduledEnd &&
      slots.some((s) => s.localTime === at.time) &&
      start.getTime() + (+own.scheduledEnd - +own.scheduledStart) >
        +own.scheduledStart;
    if (!meetsItself && !free.some((s) => +new Date(s.time) === +start)) {
      const near = free
        .sort(
          (a, b) =>
            Math.abs(+new Date(a.time) - +start) -
            Math.abs(+new Date(b.time) - +start),
        )
        .slice(0, 5)
        .map((s) => s.localTime)
        .sort();
      throw new Error(
        near.length
          ? `${at.time} is not free on ${at.date}. Nearest free times: ${near.join(', ')}.`
          : `Nothing is free on ${at.date}. Try another day.`,
      );
    }
    return start;
  }

  async stageBooking(asker: Asker, args: z.infer<typeof StageBookingSchema>) {
    const { tenantId } = asker;
    const service = await this.service(tenantId, args.serviceId);
    if (
      args.locationId &&
      service.locationId &&
      args.locationId !== service.locationId
    )
      throw new Error(
        `${service.name} is offered at ${service.location?.name}, not at this branch.`,
      );
    const branch = await this.prisma.location.findFirst({
      where: { id: service.locationId ?? args.locationId ?? '', tenantId },
      select: { id: true, name: true, timezone: true },
    });
    if (!branch) throw new Error('Ask which branch the booking is for.');
    const staff = await this.person(
      tenantId,
      args.staffId,
      service.id,
      branch.id,
    );
    const customer = args.customerId
      ? await this.prisma.customer.findFirst({
          where: { id: args.customerId, tenantId },
          select: { id: true, name: true },
        })
      : null;
    if (args.customerId && !customer)
      throw new Error('No customer with this id. Use find_customer.');

    const start = await this.freeAt(service.id, branch.timezone, args);
    const minutes =
      service.expectedDuration || service.appointmentGranularityMins || 15;
    const who = customer?.name ?? args.customerName ?? 'Customer';
    const when = clockIn(start, branch.timezone);
    const diffSummary = [
      line('Customer', null, who),
      ...(!customer && (args.phone || args.email)
        ? [line('Contact', null, args.phone || args.email || null)]
        : []),
      line('Service', null, service.name),
      line('When', null, `${when} (${minutes} min)`),
      line('Location', null, branch.name),
      ...(staff ? [line('With', null, staff.name)] : []),
      ...(args.notes ? [line('Notes', null, args.notes)] : []),
    ];
    return this.propose(asker, {
      toolName: 'stage_booking',
      changeSummary: `Book ${service.name} for ${who} on ${when}.`,
      diffSummary,
      proposedPatch: {
        locationId: branch.id,
        serviceId: service.id,
        staffId: staff?.id,
        customerId: customer?.id,
        ...(customer
          ? {}
          : {
              customerName: args.customerName,
              phone: args.phone,
              email: args.email,
            }),
        notes: args.notes,
        scheduledStart: start.toISOString(),
        scheduledEnd: new Date(+start + minutes * 60_000).toISOString(),
      },
    });
  }

  async stageChange(
    asker: Asker,
    args: z.infer<typeof StageBookingChangeSchema>,
  ) {
    const { tenantId } = asker;
    const booking = await this.prisma.appointment.findFirst({
      where: { id: args.appointmentId, tenantId },
      include: {
        customer: { select: { name: true } },
        service: { select: { id: true, name: true } },
        location: { select: { id: true, name: true, timezone: true } },
        staff: { select: { id: true, name: true } },
      },
    });
    if (!booking) throw new Error('No booking with this id.');
    if (!OPEN_BOOKING.includes(booking.status))
      throw new Error('This booking has already started or is closed.');

    const who = booking.customer?.name ?? 'Customer';
    const zone = booking.location.timezone;
    const was = clockIn(booking.scheduledStart, zone);
    // What the person saw. Someone else may change it before they confirm.
    const seen = booking.updatedAt.toISOString();

    if (args.action === 'cancel') {
      return this.propose(asker, {
        toolName: 'stage_booking_change',
        entityId: booking.id,
        changeSummary: `Cancel ${who}'s ${booking.service.name} on ${was}.`,
        diffSummary: [
          line('Booking', `${booking.service.name}, ${was}`, 'Cancelled'),
          ...(args.reason ? [line('Reason', null, args.reason)] : []),
        ],
        proposedPatch: {
          appointmentId: booking.id,
          seen,
          changes: { status: 'CANCELLED', cancelReason: args.reason },
        },
      });
    }

    const staff = await this.person(
      tenantId,
      args.staffId,
      booking.service.id,
      booking.locationId,
    );
    const start = await this.freeAt(
      booking.service.id,
      zone,
      { ...args, staffId: staff?.id ?? booking.staffId ?? undefined },
      booking,
    );
    const lasts = +booking.scheduledEnd - +booking.scheduledStart;
    return this.propose(asker, {
      toolName: 'stage_booking_change',
      entityId: booking.id,
      changeSummary: `Move ${who}'s ${booking.service.name} to ${clockIn(start, zone)}.`,
      diffSummary: [
        line('When', was, clockIn(start, zone)),
        ...(staff && staff.id !== booking.staffId
          ? [line('With', booking.staff?.name ?? null, staff.name)]
          : []),
      ],
      proposedPatch: {
        appointmentId: booking.id,
        seen,
        changes: {
          scheduledStart: start.toISOString(),
          scheduledEnd: new Date(+start + lasts).toISOString(),
          ...(staff ? { staffId: staff.id } : {}),
        },
      },
    });
  }

  private async propose(
    asker: Asker,
    proposal: {
      toolName: string;
      entityId?: string;
      changeSummary: string;
      diffSummary: ReturnType<typeof line>[];
      proposedPatch: Record<string, unknown>;
    },
  ) {
    const { changeSummary, ...draft } = proposal;
    const { id: draftId } = await this.drafts.createDraft({
      tenantId: asker.tenantId,
      userId: asker.userId,
      threadId: asker.threadId,
      entityType: 'appointment',
      ...draft,
    });
    return {
      draftId,
      entityType: 'appointment',
      status: 'PENDING',
      changeSummary: `${changeSummary} Nothing changes until you confirm.`,
      diffSummary: draft.diffSummary,
    };
  }
}
