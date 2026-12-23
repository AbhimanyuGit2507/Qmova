import { WhatsAppGatewayService } from '../whatsapp-gateway.service';
import { WhatsappAiService } from '../whatsapp-ai.service';

describe('WhatsApp & AI Agent Hardening', () => {
  const origEnv = { ...process.env };

  afterEach(() => {
    process.env = { ...origEnv };
  });

  it('WhatsappGatewayService fails closed in production when no provider is configured', async () => {
    process.env.NODE_ENV = 'production';
    const prisma = {
      tenant: {
        findUnique: jest.fn().mockResolvedValue({
          id: 't1',
          whatsappProvider: null,
          whatsappConnected: false,
          whatsappInstanceId: null,
          metaCloudPhoneNumberId: null,
          metaCloudToken: null,
        }),
      },
    };
    const svc = new WhatsAppGatewayService(
      prisma as never,
      {} as never,
      {} as never,
      {} as never,
      {} as never,
      {} as never,
      {} as never,
    );
    const res = await svc.send({
      tenantId: 't1',
      to: '+27821234567',
      body: 'Hi there',
    });
    expect(res.success).toBe(false);
    expect(res.error).toBe('WHATSAPP_NOT_CONFIGURED');
  });

  it('WhatsappAiService rejects unknown service names instead of defaulting to services[0]', async () => {
    const prisma = {
      customer: {
        findFirst: jest.fn().mockResolvedValue({ id: 'c1', name: 'Sam' }),
      },
      location: {
        findMany: jest.fn().mockResolvedValue([{ id: 'l1', name: 'Main' }]),
      },
      service: {
        findMany: jest
          .fn()
          .mockResolvedValue([
            { id: 's1', name: 'Haircut', expectedDuration: 45 },
          ]),
      },
    };
    const appointmentService = { create: jest.fn() };
    const svc = new WhatsappAiService(
      prisma as never,
      {} as never,
      {} as never,
      appointmentService as never,
      {} as never,
    );
    const res = await (
      svc as unknown as {
        executeBookAppointment: (
          tenantId: string,
          phone: string,
          args: { date: string; time: string; serviceName?: string },
        ) => Promise<{ success: boolean; message: string }>;
      }
    ).executeBookAppointment('t1', '+27821234567', {
      date: '2026-12-21',
      time: '10:00',
      serviceName: 'Nonexistent Service',
    });
    expect(res.success).toBe(false);
    expect(res.message).toMatch(/No service matched/i);
    expect(appointmentService.create).not.toHaveBeenCalled();
  });
});
