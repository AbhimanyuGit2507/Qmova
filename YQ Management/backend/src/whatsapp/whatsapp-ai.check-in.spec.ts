import { WhatsappAiService } from './whatsapp-ai.service';

describe('WhatsApp AI check-in of an online booking', () => {
  it('checks the existing visit in instead of creating a second ticket', async () => {
    const booked = {
      id: 'v1',
      displayId: 'Q001',
      accessToken: 'tok',
      currentState: 'SCHEDULED',
      scheduledTime: new Date(),
    };
    const prisma = {
      visit: { findMany: jest.fn().mockResolvedValue([booked]) },
      appointment: { findMany: jest.fn().mockResolvedValue([]) },
    };
    const visits = { checkIn: jest.fn(), joinQueue: jest.fn() };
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
    expect(visits.checkIn).toHaveBeenCalledWith('v1', 't1', 'CHAT');
    expect(visits.joinQueue).not.toHaveBeenCalled();
    expect(result.displayId).toBe('Q001');
  });
});
