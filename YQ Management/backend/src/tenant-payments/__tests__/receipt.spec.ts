import { TenantPaymentsService } from '../tenant-payments.service';

function desk(autoSendInvoice?: boolean, amount = 28000) {
  const dispatch = jest.fn().mockResolvedValue({ success: true });
  const prisma = {
    bookingPayment: {
      findUnique: () =>
        Promise.resolve({
          id: 'p1',
          amount,
          currency: 'ZAR',
          visitId: 'v1',
          tenant: {
            id: 't1',
            name: 'Studio Zanele',
            communicationConfig: { autoSendInvoice },
          },
          visit: {
            id: 'v1',
            displayId: 'CUT001',
            accessToken: 'tok',
            customer: { name: 'Palesa', email: 'palesa@mail.test' },
            service: { name: 'Haircut' },
            tenant: { subdomain: 'zanele' },
          },
        }),
    },
  };
  const none = {} as never;
  const service = new TenantPaymentsService(
    prisma as never,
    none,
    none,
    none,
    none,
    none,
    none,
    none,
    none,
    { dispatch } as never,
  );
  return { service, dispatch };
}

describe('the receipt for a payment', () => {
  it('goes out when money was taken at the counter', async () => {
    const { service, dispatch } = desk();
    await service.onVisitPaid({
      visitId: 'v1',
      tenantId: 't1',
      receipt: { paymentId: 'p1' },
    });
    expect(dispatch.mock.calls[0][1]).toBe('INVOICE_RECEIPT');
    expect(dispatch.mock.calls[0][2].customerEmail).toBe('palesa@mail.test');
  });

  it.each([
    // [business sends by itself, tick at the desk, sent]
    [true, undefined, 1],
    [true, false, 0],
    [false, undefined, 0],
    [false, true, 1],
  ])('auto %s, tick %s: %i sent', async (auto, asked, sent) => {
    const { service, dispatch } = desk(auto);
    await service.sendReceipt('p1', asked);
    expect(dispatch).toHaveBeenCalledTimes(sent);
  });

  it('is not sent for a visit recorded as free', async () => {
    const { service, dispatch } = desk(true, 0);
    await service.sendReceipt('p1', true);
    expect(dispatch).not.toHaveBeenCalled();
  });
});
