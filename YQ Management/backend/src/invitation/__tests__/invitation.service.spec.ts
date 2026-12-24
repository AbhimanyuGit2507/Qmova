import { InvitationService } from '../invitation.service';

describe('InvitationService', () => {
  const invite = {
    email: 'sam@example.com',
    role: 'STAFF' as const,
    allowedLocationIds: [],
    allowedPages: ['my-desk'],
  };
  const prisma = {
    tenant: { findUniqueOrThrow: jest.fn() },
    user: { findFirst: jest.fn(), count: jest.fn() },
    invitation: {
      findFirst: jest.fn(),
      count: jest.fn(),
      create: jest.fn(),
      update: jest.fn(),
    },
  };
  const email = { sendTeamInviteEmail: jest.fn() };
  const subscription = { checkLimit: jest.fn() };
  const service = new InvitationService(
    prisma as never,
    email as never,
    subscription as never,
  );

  beforeEach(() => {
    jest.resetAllMocks();
    prisma.tenant.findUniqueOrThrow.mockResolvedValue({ name: 'Botha Auto' });
    prisma.user.count.mockResolvedValue(1);
    prisma.invitation.count.mockResolvedValue(0);
    prisma.invitation.create.mockResolvedValue({ code: 'NEW' });
    prisma.invitation.update.mockResolvedValue({ code: 'AGAIN' });
  });

  it('creates the invite and emails its code', async () => {
    await service.inviteByEmail('t1', invite, 'Pieter');
    expect(prisma.invitation.create).toHaveBeenCalledWith({
      data: expect.objectContaining({ ...invite, tenantId: 't1', maxUses: 1 }),
    });
    expect(email.sendTeamInviteEmail).toHaveBeenCalledWith(
      'sam@example.com',
      'NEW',
      'Pieter',
      'Botha Auto',
      'STAFF',
    );
  });

  it('renews an open invite instead of adding a second one', async () => {
    prisma.invitation.findFirst.mockResolvedValue({ id: 'i1' });
    await service.inviteByEmail('t1', invite, 'Pieter');
    expect(prisma.invitation.create).not.toHaveBeenCalled();
    expect(subscription.checkLimit).not.toHaveBeenCalled();
    expect(email.sendTeamInviteEmail.mock.calls[0][1]).toBe('AGAIN');
  });

  it('refuses someone who is already on the team', async () => {
    prisma.user.findFirst.mockResolvedValue({ id: 'u1' });
    await expect(service.inviteByEmail('t1', invite, 'Pieter')).rejects.toThrow(
      'already on your team',
    );
    expect(email.sendTeamInviteEmail).not.toHaveBeenCalled();
  });

  it('keeps to the plan limit, for links too', async () => {
    subscription.checkLimit.mockRejectedValue(new Error('limit'));
    await expect(service.inviteByEmail('t1', invite, 'Pieter')).rejects.toThrow(
      'limit',
    );
    await expect(service.createJoinCode('t1', 'STAFF', [])).rejects.toThrow(
      'limit',
    );
    expect(prisma.invitation.create).not.toHaveBeenCalled();
  });
});
