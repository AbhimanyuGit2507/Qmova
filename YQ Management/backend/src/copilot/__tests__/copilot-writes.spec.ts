import { copilotCaller, whyCopilotWriteRefused } from '../copilot-access';
import { DraftsService } from '../drafts/drafts.service';
import { clockIn, momentIn, RecordsTools } from '../tools/records.tools';
import {
  StageCatalogBatchMutationSchema,
  StageLocationUpdateSchema,
  StageServiceUpdateSchema,
} from '../tools/operations.tools';

const person = (role: string, pages: string[] = [], branches: string[] = []) =>
  copilotCaller({ role, allowedPages: pages, allowedLocationIds: branches });

describe('changes through the assistant', () => {
  const price = 'stage_service_update';

  it('follow the same rights as the normal page', () => {
    const at = { branches: ['a'] };
    expect(whyCopilotWriteRefused(person('STAFF'), price, at)).toBeTruthy();
    expect(whyCopilotWriteRefused(person('MANAGER'), price, at)).toBeTruthy();
    expect(
      whyCopilotWriteRefused(
        person('MANAGER', ['settings-operations']),
        price,
        at,
      ),
    ).toBeNull();
    expect(whyCopilotWriteRefused(person('ADMIN'), price, at)).toBeNull();
  });

  it('stay inside the branches of the person', () => {
    const one = person('MANAGER', ['settings-operations'], ['a']);
    const at = (...branches: Array<string | null>) =>
      whyCopilotWriteRefused(one, price, { branches });
    expect(at('a')).toBeNull();
    expect(at('a', 'b')).toBeTruthy();
    expect(at(null)).toBeTruthy();
  });

  it('keep owner-only settings for owners and admins', () => {
    const change = { settings: ['chatbot.enabled'], branches: [null] };
    const tool = 'stage_settings_patch';
    expect(
      whyCopilotWriteRefused(person('MANAGER'), tool, change),
    ).toBeTruthy();
    expect(whyCopilotWriteRefused(person('OWNER'), tool, change)).toBeNull();
  });

  it('refuse a tool nobody decided on, and removing a room, to managers', () => {
    const all = person('MANAGER', ['settings-operations']);
    expect(
      whyCopilotWriteRefused(all, 'stage_new_thing', { branches: ['a'] }),
    ).toBeTruthy();
    expect(
      whyCopilotWriteRefused(all, 'stage_resource_update', {
        branches: ['a'],
        removes: true,
      }),
    ).toBeTruthy();
  });
});

describe('values the assistant may propose', () => {
  const service = (patch: object) =>
    StageServiceUpdateSchema.safeParse({
      serviceId: 's',
      patch,
      changeSummary: 'x',
    }).success;

  it.each([
    { basePrice: -50 },
    { basePrice: 1e12 },
    { name: ' ' },
    { expectedDuration: 0 },
    { expectedDuration: 99_999 },
    { concurrentSlots: 0 },
  ])('refuses %j', (patch) => expect(service(patch)).toBe(false));

  it('takes ordinary ones', () => {
    expect(service({ basePrice: 0, name: 'Cut', expectedDuration: 45 })).toBe(
      true,
    );
  });

  it('checks time zones and item prices', () => {
    const base = { changeSummary: 'x' };
    expect(
      StageLocationUpdateSchema.safeParse({
        ...base,
        locationId: 'l',
        patch: { timezone: 'Mars/Base' },
      }).success,
    ).toBe(false);
    const item = (op: object) =>
      StageCatalogBatchMutationSchema.safeParse({
        ...base,
        serviceId: 's',
        operations: [op],
      }).success;
    expect(item({ action: 'add', name: 'Tea', price: -1 })).toBe(false);
    expect(item({ action: 'add', price: 5 })).toBe(false);
    expect(item({ action: 'price_adjust_flat', itemId: 'i', price: -1 })).toBe(
      true,
    );
  });
});

describe('approving a suggestion', () => {
  const make = (over: object = {}, claimed = 1) => {
    const draft = {
      id: 'd',
      status: 'PENDING',
      toolName: 'stage_service_update',
      entityType: 'service',
      entityId: 's',
      proposedPatch: { basePrice: 100 },
      createdAt: new Date(),
      ...over,
    };
    const prisma: any = {
      copilotActionDraft: {
        findFirst: jest.fn().mockResolvedValue(draft),
        updateMany: jest.fn().mockResolvedValue({ count: claimed }),
      },
      service: {
        findMany: jest.fn().mockResolvedValue([{ locationId: 'a' }]),
        updateMany: jest.fn().mockResolvedValue({ count: 1 }),
      },
    };
    prisma.$transaction = (fn: any) => fn(prisma);
    return { prisma, drafts: new DraftsService(prisma, {} as never) };
  };

  it('is refused to a manager who may not change prices', async () => {
    const { prisma, drafts } = make();
    await expect(
      drafts.confirmDraft('t', 'u', 'd', person('MANAGER')),
    ).rejects.toThrow("can't change this");
    expect(prisma.service.updateMany).not.toHaveBeenCalled();
  });

  it('is refused after a day', async () => {
    const { drafts } = make({ createdAt: new Date(Date.now() - 25 * 36e5) });
    await expect(
      drafts.confirmDraft('t', 'u', 'd', person('OWNER')),
    ).rejects.toThrow('more than a day old');
  });

  it('changes nothing when somebody else approved it a moment before', async () => {
    const { prisma, drafts } = make({}, 0);
    await expect(
      drafts.confirmDraft('t', 'u', 'd', person('OWNER')),
    ).rejects.toThrow('already handled');
    expect(prisma.service.updateMany).not.toHaveBeenCalled();
  });

  it('works for an owner', async () => {
    const { prisma, drafts } = make();
    await drafts.confirmDraft('t', 'u', 'd', person('OWNER'));
    expect(prisma.service.updateMany).toHaveBeenCalled();
  });
});

describe('answers of the assistant', () => {
  it('count everyone who waits, also when the list is short', async () => {
    const minutesAgo = (n: number) => new Date(Date.now() - n * 60_000);
    const visit = (displayId: string, currentState: string, ago: number) => ({
      id: displayId,
      displayId,
      currentState,
      createdAt: minutesAgo(ago),
      waitingStart: minutesAgo(ago),
      scheduledTime: null,
      priority: displayId === 'Q9' ? 100 : 0,
      metadata:
        displayId === 'Q3'
          ? { lastAnnouncedAt: new Date().toISOString() }
          : null,
    });
    const tools = new RecordsTools({
      visit: {
        findMany: () =>
          Promise.resolve([
            visit('Q1', 'WAITING', 50),
            visit('Q2', 'CHECKED_IN', 40),
            visit('Q3', 'WAITING', 30),
            visit('Q4', 'IN_SERVICE', 60),
            visit('Q9', 'WAITING', 5),
          ]),
      },
    } as never);
    const answer = await tools.queryLiveQueue('t', {
      status: 'WAITING',
      limit: 1,
    });
    expect(answer.totals).toEqual({
      waiting: 4,
      ofWhomCalled: 1,
      inService: 1,
    });
    expect(answer.visits.map((v) => v.ticket)).toEqual(['Q9']);
    expect(answer.longestWaiting?.ticket).toBe('Q1');
  });

  it('take a day as the whole day at the business', () => {
    const zone = 'Africa/Johannesburg';
    expect(momentIn('2026-12-24', zone, 'start').toISOString()).toBe(
      '2026-12-23T22:00:00.000Z',
    );
    expect(momentIn('2026-12-24', zone, 'end').toISOString()).toBe(
      '2026-12-24T21:59:59.999Z',
    );
    expect(clockIn(new Date('2026-12-25T07:00:00Z'), zone)).toContain('09:00');
    expect(() => momentIn('next week', zone, 'start')).toThrow('not a date');
  });
});
