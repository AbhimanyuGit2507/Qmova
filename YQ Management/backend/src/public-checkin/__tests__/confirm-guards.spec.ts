import { PublicCheckinService } from '../public-checkin.service';

const inDays = (n: number) => new Date(Date.now() + n * 86_400_000);

function build(currentState: string, scheduledTime: Date | null) {
  const update = jest.fn().mockResolvedValue({ id: 'v1', tenantId: 't1' });
  const prisma: any = {
    checkInOtp: {
      findFirst: jest
        .fn()
        .mockResolvedValue({ tenantId: 't1', phone: 'a@b.co' }),
    },
    visit: {
      findFirst: jest.fn().mockResolvedValue({
        id: 'v1',
        customerId: 'c1',
        currentState,
        scheduledTime,
        location: { timezone: 'Africa/Johannesburg' },
      }),
      count: jest.fn().mockResolvedValue(0),
    },
    customer: { count: jest.fn().mockResolvedValue(1) },
    $transaction: jest.fn(async (fn: any) =>
      fn({ visit: { update }, outboxEvent: { create: jest.fn() } }),
    ),
  };
  const svc = new PublicCheckinService(prisma, {} as any, {} as any, {} as any);
  return { svc, update };
}

describe('self check-in confirm', () => {
  it.each(['CANCELLED', 'ABANDONED', 'NO_SHOW', 'PENDING_PAYMENT'])(
    'does not revive a %s booking',
    async (state) => {
      const { svc, update } = build(state, new Date());
      await expect(svc.confirmCheckIn('v1', 's')).rejects.toThrow(
        'cannot be checked in',
      );
      expect(update).not.toHaveBeenCalled();
    },
  );

  it('refuses a booking for a later day', async () => {
    const { svc, update } = build('SCHEDULED', inDays(2));
    await expect(svc.confirmCheckIn('v1', 's')).rejects.toThrow('later day');
    expect(update).not.toHaveBeenCalled();
  });

  it("checks in today's booking", async () => {
    const { svc, update } = build('SCHEDULED', new Date());
    await svc.confirmCheckIn('v1', 's').catch(() => undefined);
    expect(update).toHaveBeenCalled();
  });

  it.each([undefined, null, '', { not: '' }])(
    'wants a code that was proved, not %p',
    async (session) => {
      const { svc, update } = build('SCHEDULED', new Date());
      await expect(
        svc.confirmCheckIn('v1', session as unknown as string),
      ).rejects.toThrow('new code');
      expect(update).not.toHaveBeenCalled();
    },
  );
});
