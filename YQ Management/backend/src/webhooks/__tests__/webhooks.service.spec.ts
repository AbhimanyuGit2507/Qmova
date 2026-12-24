import { BadRequestException } from '@nestjs/common';
import * as https from 'https';
import { EventEmitter } from 'events';
import { WebhooksService } from '../webhooks.service';
import { WebhookUrlValidator } from '../webhook-url-validator.service';

jest.mock('https', () => ({
  request: jest.fn(),
}));

describe('WebhooksService SSRF defense', () => {
  afterEach(() => {
    jest.clearAllMocks();
  });

  it('validates webhook URL at registration time', async () => {
    const prisma = { webhookEndpoint: { create: jest.fn() } } as any;
    const validator = new WebhookUrlValidator();
    const service = new WebhooksService(prisma, validator);

    await expect(
      service.createWebhook('t1', {
        url: 'https://169.254.169.254/latest',
        events: ['VISIT_CREATED'],
      }),
    ).rejects.toThrow(BadRequestException);
    expect(prisma.webhookEndpoint.create).not.toHaveBeenCalled();
  });

  it('pins validated IP at connection time and rejects 3xx redirects', async () => {
    const prisma = {
      webhookEndpoint: {
        findUnique: jest.fn().mockResolvedValue({
          id: 'ep1',
          active: true,
          url: 'https://hooks.example.com/events',
          payloadFormat: 'DEFAULT',
        }),
      },
      webhookDelivery: { updateMany: jest.fn() },
    } as any;
    const validator = {
      validate: jest.fn().mockResolvedValue(undefined),
      validateAndResolve: jest.fn().mockResolvedValue({
        hostname: 'hooks.example.com',
        addresses: [{ address: '93.184.216.34', family: 4 }],
      }),
    } as any;
    const service = new WebhooksService(prisma, validator);

    const requestMock = https.request as unknown as jest.Mock;
    requestMock.mockImplementation((_url: any, opts: any, cb: any) => {
      opts.lookup(
        'hooks.example.com',
        {},
        (err: any, addr: string, fam: number) => {
          expect(err).toBeNull();
          expect(addr).toBe('93.184.216.34');
          expect(fam).toBe(4);
        },
      );
      const res = new EventEmitter() as any;
      res.statusCode = 302;
      res.resume = jest.fn();
      cb(res);
      const req = new EventEmitter() as any;
      req.write = jest.fn();
      req.end = jest.fn();
      return req;
    });

    await expect(
      service.deliver(
        {
          deliveryId: 'd1',
          endpointId: 'ep1',
          event: 'VISIT_CREATED',
          body: '{}',
        },
        1,
        false,
      ),
    ).rejects.toThrow(/failed to deliver/i);

    expect(validator.validateAndResolve).toHaveBeenCalledWith(
      'https://hooks.example.com/events',
    );
    expect(requestMock).toHaveBeenCalledTimes(1);
  });
});
