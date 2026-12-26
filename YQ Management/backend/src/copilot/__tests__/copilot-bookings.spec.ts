import { DraftsService } from '../drafts/drafts.service';
import { authorizeCopilotTool, type CopilotCaller } from '../copilot-access';
import {
  BookingTools,
  StageBookingChangeSchema,
  StageBookingSchema,
} from '../tools/booking.tools';

const NORTH = 'north';
const SOUTH = 'south';
const caller = (more: Partial<CopilotCaller> = {}): CopilotCaller => ({
  role: 'STAFF',
  pages: ['appointments'],
  scope: {
    all: false,
    locationIds: [NORTH],
    serviceIds: [],
    source: 'membership',
  },
  ...more,
});
const owner = caller({
  role: 'OWNER',
  pages: [],
  scope: { all: true, locationIds: [], serviceIds: [], source: 'role' },
});

const start = new Date('2027-01-11T07:00:00.000Z'); // 09:00 in Johannesburg
const booking = {
  id: `${NORTH}-booking`,
  tenantId: 't',
  status: 'SCHEDULED',
  locationId: NORTH,
  staffId: null,
  scheduledStart: start,
  scheduledEnd: new Date(+start + 30 * 60_000),
  updatedAt: start,
  customer: { name: 'Nia' },
  service: { id: `${NORTH}-service`, name: 'Check-up' },
  location: { id: NORTH, name: 'North', timezone: 'Africa/Johannesburg' },
  staff: null,
};

const setup = (draft: object = {}, claimed = 1) => {
  const branches = jest.fn(({ where }: any) =>
    Promise.resolve(
      where.id.in.map((id: string) => ({ locationId: id.split('-')[0] })),
    ),
  );
  const prisma: any = {
    copilotActionDraft: {
      create: jest.fn(({ data }: any) => Promise.resolve({ id: 'd', ...data })),
      findFirst: jest.fn().mockResolvedValue({
        id: 'd',
        status: 'PENDING',
        createdBy: 'someone',
        createdAt: new Date(),
        toolName: 'stage_booking',
        entityType: 'appointment',
        entityId: null,
        diffSummary: [],
        proposedPatch: { locationId: NORTH, serviceId: `${NORTH}-service` },
        ...draft,
      }),
      update: jest.fn(),
      updateMany: jest.fn().mockResolvedValue({ count: claimed }),
    },
    service: {
      findMany: branches,
      findFirst: jest.fn().mockResolvedValue({
        id: `${NORTH}-service`,
        name: 'Check-up',
        locationId: NORTH,
        expectedDuration: 30,
        location: booking.location,
      }),
    },
    staff: { findMany: branches },
    appointment: {
      findMany: branches,
      findFirst: jest.fn().mockResolvedValue(booking),
    },
    location: { findFirst: jest.fn().mockResolvedValue(booking.location) },
    customer: {
      count: jest.fn().mockResolvedValue(1),
      findFirst: jest.fn().mockResolvedValue({ id: 'c', name: 'Nia' }),
    },
    auditLog: { create: jest.fn() },
  };
  const appointments = {
    create: jest.fn().mockResolvedValue({ id: 'new' }),
    update: jest.fn().mockResolvedValue({ id: booking.id }),
    findOne: jest.fn().mockResolvedValue(booking),
  };
  const drafts = new DraftsService(prisma, appointments as never);
  const slot = (localTime: string, available = true) => ({
    localTime,
    available,
    time: new Date(`2027-01-11T${localTime}:00.000+02:00`).toISOString(),
  });
  const services = {
    getAvailableSlots: jest
      .fn()
      .mockResolvedValue([
        slot('09:00', false),
        slot('09:15', false),
        slot('10:00'),
        slot('10:30'),
      ]),
  };
  const tools = new BookingTools(
    prisma,
    drafts,
    services as never,
    { lookup: jest.fn().mockResolvedValue([]) } as never,
  );
  return { prisma, appointments, drafts, tools };
};
const asker = { tenantId: 't', userId: 'u', threadId: 'th', caller: caller() };

describe('who may book through the assistant', () => {
  it.each(['find_booking_times', 'find_customer'])('%s', (tool) => {
    expect(authorizeCopilotTool(caller(), tool, {})).toEqual({ args: {} });
    expect(authorizeCopilotTool(owner, tool, {})).toEqual({ args: {} });
    expect(
      authorizeCopilotTool(caller({ pages: ['my-desk'] }), tool, {}),
    ).toMatchObject({ error: expect.stringContaining("can't make bookings") });
  });

  it('is limited to their own branches, everywhere for an owner', async () => {
    const { drafts, prisma } = setup();
    const why = (who: CopilotCaller, change: object) =>
      drafts.whyRefused('t', who, 'stage_booking', change);
    expect(await why(caller(), { serviceId: `${NORTH}-1` })).toBeNull();
    for (const change of [
      { serviceId: `${SOUTH}-1` },
      { locationId: SOUTH },
      { serviceId: `${NORTH}-1`, staffId: `${SOUTH}-1` },
      { appointmentId: `${SOUTH}-1` },
      { appointmentId: `${NORTH}-1`, changes: { staffId: `${SOUTH}-1` } },
    ]) {
      expect(await why(caller(), change)).toContain('no access');
      expect(await why(owner, change)).toBeNull();
    }
    prisma.customer.count.mockResolvedValue(0);
    expect(await why(caller(), { customerId: 'c' })).toContain('no access');
    expect(await why(caller({ pages: [] }), {})).toContain("can't make");
  });

  it('still keeps other changes away from staff', async () => {
    const { drafts } = setup();
    expect(
      await drafts.whyRefused('t', caller(), 'stage_service_update', {
        serviceId: `${NORTH}-1`,
      }),
    ).toContain('only managers');
  });
});

describe('proposing a booking', () => {
  const wanted = {
    serviceId: `${NORTH}-service`,
    date: '2027-01-11',
    time: '10:00',
    customerName: 'Nia',
  };

  it('uses the clock of the branch', async () => {
    const { tools, prisma, appointments } = setup();
    await tools.stageBooking(asker, StageBookingSchema.parse(wanted));
    expect(
      prisma.copilotActionDraft.create.mock.calls[0][0].data.proposedPatch,
    ).toMatchObject({
      locationId: NORTH,
      scheduledStart: '2027-01-11T08:00:00.000Z',
      scheduledEnd: '2027-01-11T08:30:00.000Z',
    });
    expect(appointments.create).not.toHaveBeenCalled();
  });

  it('names free times when the wanted one is taken', async () => {
    const { tools } = setup();
    await expect(
      tools.stageBooking(asker, { ...wanted, time: '09:00' }),
    ).rejects.toThrow('Nearest free times: 10:00, 10:30.');
  });

  it('needs to know who it is for', () => {
    expect(
      StageBookingSchema.safeParse({ ...wanted, customerName: undefined })
        .success,
    ).toBe(false);
  });

  it('can move a booking into its own time', async () => {
    const { tools } = setup();
    const move = StageBookingChangeSchema.parse({
      action: 'move',
      appointmentId: booking.id,
      date: '2027-01-11',
      time: '09:15',
    });
    expect((await tools.stageChange(asker, move)).draftId).toBe('d');
  });

  it('leaves a closed booking alone', async () => {
    const { tools, prisma } = setup();
    prisma.appointment.findFirst.mockResolvedValue({
      ...booking,
      status: 'COMPLETED',
    });
    await expect(
      tools.stageChange(asker, { action: 'cancel', appointmentId: 'x' }),
    ).rejects.toThrow('already started or is closed');
  });
});

describe('confirming a booking', () => {
  it('books like the Schedule page, in the name of the business', async () => {
    const { drafts, appointments } = setup();
    await drafts.confirmDraft('t', 'u', 'd', caller());
    expect(appointments.create).toHaveBeenCalledWith(
      expect.objectContaining({ tenantId: 't', bookingSource: 'RECEPTION' }),
    );
  });

  it('books once for two clicks', async () => {
    const { drafts, appointments } = setup({}, 0);
    await expect(drafts.confirmDraft('t', 'u', 'd', caller())).rejects.toThrow(
      'already handled',
    );
    expect(appointments.create).not.toHaveBeenCalled();
  });

  it('can be tried again when the time was taken', async () => {
    const { drafts, appointments, prisma } = setup();
    appointments.create.mockRejectedValue(new Error('taken'));
    await expect(drafts.confirmDraft('t', 'u', 'd', caller())).rejects.toThrow(
      'taken',
    );
    expect(prisma.copilotActionDraft.updateMany).toHaveBeenLastCalledWith(
      expect.objectContaining({
        data: { status: 'PENDING', appliedAt: null },
      }),
    );
  });

  it('is checked again, for whoever confirms', async () => {
    const { drafts, appointments } = setup({
      proposedPatch: { locationId: SOUTH, serviceId: `${SOUTH}-service` },
    });
    await expect(drafts.confirmDraft('t', 'u', 'd', caller())).rejects.toThrow(
      'no access',
    );
    await expect(drafts.rejectDraft('t', 'u', 'd', caller())).rejects.toThrow(
      'no access',
    );
    expect(appointments.create).not.toHaveBeenCalled();
  });

  it('does not touch a booking somebody else changed', async () => {
    const { drafts, appointments } = setup({
      toolName: 'stage_booking_change',
      proposedPatch: {
        appointmentId: booking.id,
        seen: '2020-01-01T00:00:00.000Z',
        changes: { status: 'CANCELLED' },
      },
    });
    await expect(drafts.confirmDraft('t', 'u', 'd', owner)).rejects.toThrow(
      'changed in the meantime',
    );
    expect(appointments.update).not.toHaveBeenCalled();
  });
});
