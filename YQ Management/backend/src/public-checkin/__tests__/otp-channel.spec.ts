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
    checkInOtp: { findMany: jest.fn().mockResolvedValue([]), create },
  };
  const send = jest.fn().mockResolvedValue({ success: true });
  const svc = new PublicCheckinService(
    prisma,
    { executeWhatsAppMessage: send } as any,
    {} as any,
    {} as any,
  );
  return { svc, create, send, prisma };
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

  it('does not claim a send when the message cannot be sent', async () => {
    const { svc, send } = build(true);
    send.mockRejectedValue(new Error('provider down'));
    await expect(svc.sendOtp(dto)).rejects.toThrow('use email');
  });

  it('does not claim a send when delivery fails', async () => {
    const { svc, send } = build(true);
    send.mockResolvedValue({ success: false, error: 'not on WhatsApp' });
    await expect(svc.sendOtp(dto)).rejects.toThrow('use email');
  });

  it('counts every way of writing one number together', async () => {
    const { svc, prisma, send } = build(true);
    prisma.checkInOtp.findMany.mockResolvedValue([
      { phone: '+27 82 123 4567' },
      { phone: '0821234567' },
      { phone: '+27-82-1234567' },
      { phone: '+27830000000' },
    ]);
    await expect(svc.sendOtp(dto)).rejects.toThrow('Too many codes');
    expect(send).not.toHaveBeenCalled();
  });
});
