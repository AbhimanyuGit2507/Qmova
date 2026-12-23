import { createHmac } from 'crypto';
import { createServer, IncomingHttpHeaders, Server } from 'http';
import type { AddressInfo } from 'net';
import { encrypt } from '../../utils/encryption.util';
import { webhookVisitSelect } from '../webhook-payload';
import { DeliveryJob, WebhooksService } from '../webhooks.service';

const visit = {
  id: 'v1',
  tenantId: 't1',
  customerId: 'c1',
  locationId: 'l1',
  serviceId: 's1',
  currentState: 'IN_SERVICE',
  createdAt: new Date('2026-01-01T10:00:00Z'),
  customer: { id: 'c1', name: encrypt('Ada'), email: null, phone: null },
  location: { id: 'l1', name: 'Main', timezone: 'UTC' },
};

type Endpoint = {
  id: string;
  url: string;
  secret: string | null;
  active: boolean;
  payloadFormat: string;
};

describe('webhook delivery', () => {
  let server: Server;
  let url: string;
  let answer = 200;
  const received: { headers: IncomingHttpHeaders; body: string }[] = [];
  let endpoints: Endpoint[];
  const updateMany = jest.fn();
  const addBulk = jest.fn();
  const prisma = {
    webhookEndpoint: {
      findMany: jest.fn(() => Promise.resolve(endpoints)),
      findUnique: ({ where }: { where: { id: string } }) =>
        Promise.resolve(endpoints.find((e) => e.id === where.id) ?? null),
    },
    webhookDelivery: { createMany: jest.fn(), updateMany },
    visit: { findFirst: jest.fn().mockResolvedValue(visit) },
  };
  const service = new WebhooksService(prisma as never, undefined, {
    addBulk,
  } as never);
  const queued = () =>
    (addBulk.mock.calls as [{ data: DeliveryJob }[]][]).flatMap(([jobs]) =>
      jobs.map((j) => j.data),
    );

  beforeAll((done) => {
    server = createServer((req, res) => {
      let body = '';
      req.on('data', (chunk: Buffer) => (body += chunk.toString()));
      req.on('end', () => {
        received.push({ headers: req.headers, body });
        res.statusCode = answer;
        res.end();
      });
    }).listen(0, '127.0.0.1', () => {
      url = `http://127.0.0.1:${(server.address() as AddressInfo).port}/hook`;
      done();
    });
  });
  afterAll((done) => {
    server.close(done);
  });
  beforeEach(() => {
    answer = 200;
    received.length = 0;
    updateMany.mockClear();
    addBulk.mockClear();
    prisma.webhookEndpoint.findMany.mockClear();
    const base = { url, active: true, payloadFormat: 'DEFAULT' };
    endpoints = [
      { ...base, id: 'ep1', secret: encrypt('a-secret-of-the-shop') },
      { ...base, id: 'ep2', secret: null, payloadFormat: 'FHIR_ENCOUNTER' },
    ];
  });

  it('queues each address separately and the same way when the job is retried', async () => {
    const payload = { visitId: 'v1', queueId: 'q1' };
    await service.triggerWebhooks('t1', 'VISIT_CREATED', payload, 'job1');
    await service.triggerWebhooks('t1', 'VISIT_CREATED', payload, 'job1');
    await service.triggerWebhooks('t1', 'VISIT_CREATED', payload, 'job2');
    const ids = queued().map((j) => j.deliveryId);
    expect(ids.slice(0, 2)).toEqual(ids.slice(2, 4));
    expect(new Set(ids).size).toBe(4);
  });

  it('asks only for switched-on addresses, treating no events as all', async () => {
    await service.triggerWebhooks('t1', 'VISIT_CREATED', {}, 'j');
    expect(prisma.webhookEndpoint.findMany.mock.calls[0]).toMatchObject([
      {
        where: {
          tenantId: 't1',
          active: true,
          OR: [
            { events: { has: 'VISIT_CREATED' } },
            { events: { isEmpty: true } },
          ],
        },
      },
    ]);
  });

  it('never sends links, tokens, notes or anything else from the event', async () => {
    const payload = {
      visitId: 'v1',
      accessToken: 'TOKEN',
      staff: { deskToken: 'TOKEN' },
      notes: 'TOKEN',
    };
    await service.triggerWebhooks('t1', 'VISIT_CREATED', payload, 'j');
    for (const { body } of queued()) {
      expect(body).not.toContain('TOKEN');
      expect(body).toContain('Ada');
    }
    const selected = JSON.stringify(webhookVisitSelect);
    expect(selected).not.toMatch(/token|notes|formResponses|lineItems/i);
  });

  it('signs the time and the exact body, and logs the delivery', async () => {
    await service.triggerWebhooks(
      't1',
      'VISIT_CREATED',
      { visitId: 'v1' },
      'j',
    );
    const [signed, unsigned] = queued();
    await service.deliver(signed, 1, false);
    const { headers, body } = received[0];
    const time = headers['x-qmova-timestamp'] as string;
    const expected = createHmac('sha256', 'a-secret-of-the-shop')
      .update(`${time}.${body}`)
      .digest('hex');
    expect(headers['x-qmova-signature']).toBe(`v1=${expected}`);
    expect(Math.abs(Date.now() / 1000 - Number(time))).toBeLessThan(5);
    expect(headers['x-qmova-delivery']).toBe(signed.deliveryId);
    expect(updateMany.mock.calls[0]).toMatchObject([
      { data: { status: 'DELIVERED', attempts: 1, responseStatus: 200 } },
    ]);

    await service.deliver(unsigned, 1, false);
    expect(received[1].headers['x-qmova-signature']).toBeUndefined();
    expect(JSON.parse(received[1].body)).toMatchObject({
      resourceType: 'Encounter',
      status: 'in-progress',
    });
  });

  it('asks for a retry until the last attempt, then records the failure', async () => {
    answer = 500;
    const job = {
      deliveryId: 'd',
      endpointId: 'ep1',
      event: 'VISIT_CREATED',
      body: '{}',
    };
    await expect(service.deliver(job, 1, false)).rejects.toThrow('500');
    await expect(service.deliver(job, 8, true)).rejects.toThrow('500');
    expect(updateMany.mock.calls).toMatchObject([
      [{ data: { status: 'PENDING', attempts: 1 } }],
      [{ data: { status: 'FAILED', attempts: 8, responseStatus: 500 } }],
    ]);
  });

  it('stops quietly when the address was switched off or removed', async () => {
    endpoints[0].active = false;
    const job = { deliveryId: 'd', event: 'x', body: '{}' };
    await service.deliver({ ...job, endpointId: 'ep1' }, 1, false);
    await service.deliver({ ...job, endpointId: 'gone' }, 1, false);
    expect(received).toHaveLength(0);
    expect(updateMany).toHaveBeenCalledTimes(1);
  });
});
