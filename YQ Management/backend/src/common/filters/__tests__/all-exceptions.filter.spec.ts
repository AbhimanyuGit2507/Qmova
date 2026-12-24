import { ConflictException, HttpException } from '@nestjs/common';
import { AllExceptionsFilter, isDbBusyError } from '../all-exceptions.filter';

function run(exception: unknown, headersSent = false) {
  const reply = jest.fn();
  const setHeader = jest.fn();
  const prisma: any = {
    systemLog: { create: jest.fn().mockResolvedValue({}) },
  };
  const filter = new AllExceptionsFilter(
    { httpAdapter: { reply, setHeader, getRequestUrl: () => '/x' } } as any,
    prisma,
  );
  const host: any = {
    switchToHttp: () => ({
      getRequest: () => ({
        url: '/x',
        method: 'POST',
        headers: {},
        query: {},
        body: {},
      }),
      getResponse: () => ({ headersSent }),
    }),
  };
  return filter
    .catch(exception, host)
    .then(() => ({ reply, setHeader, prisma }));
}

describe('AllExceptionsFilter', () => {
  it('leaves an answer that was already sent alone', async () => {
    const { reply } = await run(new HttpException('Forbidden', 403), true);
    expect(reply).not.toHaveBeenCalled();
  });

  it('tells a 402 caller the amount owed', async () => {
    const { reply } = await run(
      new HttpException(
        { message: 'pending', amountDue: 15000, currency: 'ZAR' },
        402,
      ),
    );
    expect(reply.mock.calls[0][1]).toMatchObject({
      amountDue: 15000,
      currency: 'ZAR',
    });
  });

  it('returns the newer record on an edit conflict, and does not log it', async () => {
    const { reply, prisma } = await run(
      new ConflictException({
        code: 'RECORD_CHANGED',
        message: 'changed',
        current: { plan: 'rest' },
      }),
    );
    expect(reply.mock.calls[0][1]).toMatchObject({ current: { plan: 'rest' } });
    expect(JSON.stringify(prisma.systemLog.create.mock.calls)).not.toContain(
      'rest',
    );
  });

  it('maps pool timeout to 503 with Retry-After', async () => {
    const e: any = new Error(
      'Timed out fetching a new connection from the connection pool',
    );
    e.code = 'P2024';
    const { reply, setHeader, prisma } = await run(e);
    expect(reply.mock.calls[0][2]).toBe(503);
    expect(setHeader).toHaveBeenCalledWith(
      expect.anything(),
      'Retry-After',
      '2',
    );
    expect(prisma.systemLog.create).not.toHaveBeenCalled();
  });

  it('maps "Transaction already closed" to 503', async () => {
    const { reply } = await run(
      new Error('Transaction already closed: timeout'),
    );
    expect(reply.mock.calls[0][2]).toBe(503);
  });

  it('maps pg connect timeout to 503', () => {
    expect(
      isDbBusyError(new Error('timeout exceeded when trying to connect')),
    ).toBe(true);
  });

  it('keeps P2002 as 409', async () => {
    const e: any = new Error('dup');
    e.code = 'P2002';
    const { reply } = await run(e);
    expect(reply.mock.calls[0][2]).toBe(409);
  });

  it('forwards the machine code of an HttpException', async () => {
    const { reply } = await run(
      new ConflictException({ code: 'SLOT_TAKEN', message: 'taken' }),
    );
    expect(reply.mock.calls[0][1]).toMatchObject({
      code: 'SLOT_TAKEN',
      message: 'taken',
    });
    expect(reply.mock.calls[0][2]).toBe(409);
  });
});
