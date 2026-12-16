import { WhatsappAiService } from './whatsapp-ai.service';

describe('WhatsApp AI check-in of an online booking', () => {
  const booked = { id: 'v1', displayId: 'Q001', accessToken: 'tok' };
  const prisma = {
    appointment: {
      findFirst: jest.fn().mockResolvedValue({
        id: 'a1',
        serviceId: 's1',
        locationId: 'l1',
        customerId: 'c1',
        customer: { name: 'A', phone: '+27820000001' },
      }),
      update: jest.fn(),
    },
    visit: {
      // no visit already in the queue, then the booking's own visit
      findFirst: jest
        .fn()
        .mockImplementation(({ where }) =>
          Promise.resolve(where.appointmentId === 'a1' ? booked : null),
        ),
      update: jest.fn(),
    },
    queue: { findFirst: jest.fn().mockResolvedValue({ id: 'q1' }) },
  };
  const visits = { checkIn: jest.fn(), joinQueue: jest.fn() };

  it('checks the existing visit in instead of creating a second ticket', async () => {
    const service = new WhatsappAiService(
      prisma as any,
      {} as any,
      {} as any,
      {} as any,
      visits as any,
    );
    const result = await (service as any).executeCheckInTodayAppointment(
      't1',
      '+27820000001',
    );
    expect(visits.checkIn).toHaveBeenCalledWith('v1', 't1');
    expect(visits.joinQueue).not.toHaveBeenCalled();
    expect(result.displayId).toBe('Q001');
  });
});
