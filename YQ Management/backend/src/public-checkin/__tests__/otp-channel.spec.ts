import { PublicCheckinService } from '../public-checkin.service';

function build(whatsappConnected: boolean) {
  const create = jest.fn().mockResolvedValue({ id: 'o1' });
  const prisma: any = {
    tenant: {
      findUnique: jest.fn().mockResolvedValue({
        id: 't1',
        name: 'Biz',
        selfServeModeEnabled: true,
        whatsappConnected,
      }),
    },
    checkInOtp: { count: jest.fn().mockResolvedValue(0), create },
  };
  const send = jest.fn().mockResolvedValue(undefined);
  const svc = new PublicCheckinService(
    prisma,
    { sendWhatsAppMessage: send } as any,
    {} as any,
    {} as any,
  );
  return { svc, create, send };
}

const dto = { tenantId: 't1', phone: '+27821234567' };

describe('check-in OTP over WhatsApp', () => {
  it('does not claim a send when WhatsApp is not connected', async () => {
    const { svc, create, send } = build(false);
    await expect(svc.sendOtp(dto)).rejects.toThrow('use email');
    expect(create).not.toHaveBeenCalled();
    expect(send).not.toHaveBeenCalled();
  });

  it('sends when it is connected', async () => {
    const { svc, send } = build(true);
    await expect(svc.sendOtp(dto)).resolves.toMatchObject({
      channel: 'whatsapp',
    });
    expect(send).toHaveBeenCalled();
  });

  it('does not claim a send when the message cannot be queued', async () => {
    const { svc, send } = build(true);
    send.mockRejectedValue(new Error('redis down'));
    await expect(svc.sendOtp(dto)).rejects.toThrow('use email');
  });
});
