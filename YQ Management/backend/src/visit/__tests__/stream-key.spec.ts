import { Test } from '@nestjs/testing';
import { BadRequestException } from '@nestjs/common';
import { firstValueFrom, toArray, take } from 'rxjs';
import {
  PublicVisitController,
  parseStreamKeyTokens,
  redactAccessTokens,
} from '../public-visit.controller';
import { VisitService } from '../visit.service';
import { RedisService } from '../../redis/redis.service';
import { WhatsappService } from '../../whatsapp/whatsapp.service';
import { PrismaService } from '../../prisma/prisma.service';
import { VisitStepService } from '../../visit-step/visit-step.service';
import { MultiTenantEmailService } from '../../email/multi-tenant-email.service';

describe('Public visit stream key', () => {
  let controller: PublicVisitController;
  let redis: any;

  beforeEach(async () => {
    redis = { client: { set: jest.fn(), get: jest.fn() } };
    const module = await Test.createTestingModule({
      controllers: [PublicVisitController],
      providers: [
        { provide: VisitService, useValue: {} },
        { provide: RedisService, useValue: redis },
        { provide: WhatsappService, useValue: {} },
        { provide: PrismaService, useValue: {} },
        { provide: VisitStepService, useValue: {} },
        { provide: MultiTenantEmailService, useValue: {} },
      ],
    }).compile();
    controller = module.get(PublicVisitController);
  });

  it('stores body + cookie tokens under an opaque key with a TTL', async () => {
    const res = await controller.createStreamKey({ tokens: ['a'] }, {
      cookies: { qmova_session: 'b' },
    } as any);

    expect(res.key).toMatch(/^[0-9a-f]{48}$/);
    expect(redis.client.set).toHaveBeenCalledWith(
      `stream_key:${res.key}`,
      JSON.stringify(['a', 'b']),
      'EX',
      res.expiresIn,
    );
    expect(res.expiresIn).toBeGreaterThan(0);
  });

  it('rejects a request with no tokens', async () => {
    await expect(
      controller.createStreamKey({}, { cookies: {} } as any),
    ).rejects.toThrow(BadRequestException);
  });

  it('streams nothing for an unknown or expired key', async () => {
    redis.client.get.mockResolvedValue(null);
    const events = await firstValueFrom(
      controller
        .streamStatus(undefined as any, 'missing', { cookies: {} } as any)
        .pipe(take(1), toArray()),
      { defaultValue: [] },
    );
    expect(events).toEqual([]);
  });

  it('parses only string tokens from stored payloads', () => {
    expect(parseStreamKeyTokens('["a",1,"b"]')).toEqual(['a', 'b']);
    expect(parseStreamKeyTokens('not json')).toEqual([]);
    expect(parseStreamKeyTokens(null)).toEqual([]);
  });

  it('redacts access tokens from stream-key payloads', () => {
    expect(
      redactAccessTokens([{ id: 'v1', accessToken: 'secret', name: 'A' }]),
    ).toEqual([{ id: 'v1', name: 'A' }]);
  });
});
