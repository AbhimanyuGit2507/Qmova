import { test, expect } from '@playwright/test';
import {
  addAction,
  decideReplay,
  overlayActions,
  readActions,
  replayActions,
  writeActions,
  CALL_STALE_MS,
  type QueuedAction,
  type QueuedActionType,
} from '../../src/lib/offline/action-queue';
import { ApiError } from '../../src/lib/api';
import { memoryStorage } from './helpers/memory-storage';

let seq = 0;
const act = (type: QueuedActionType, visitId = 'v1', patch: Partial<QueuedAction> = {}): QueuedAction => ({
  id: `a${++seq}`,
  type,
  visitId,
  label: 'A-1',
  createdAt: 1000,
  status: 'pending',
  ...patch,
});

function harness(actions: QueuedAction[], states: Record<string, string | null>) {
  let list = actions;
  const sent: string[] = [];
  return {
    sent,
    get list() {
      return list;
    },
    read: () => list,
    save: (next: QueuedAction[]) => {
      list = next;
    },
    api: {
      readVisit: async (id: string) => (states[id] === null ? null : { id, currentState: states[id] ?? 'WAITING' }),
      send: async (a: QueuedAction): Promise<unknown> => {
        sent.push(`${a.visitId}:${a.type}`);
        states[a.visitId] =
          a.type === 'start' ? 'IN_SERVICE' : a.type === 'complete' ? 'COMPLETED' : a.type === 'no-show' ? 'NO_SHOW' : 'WAITING';
        return null;
      },
    },
  };
}

test('actions survive a reload and are sent in the order they were made', async () => {
  const storage = memoryStorage();
  writeActions([act('start', 'v1'), act('start', 'v2'), act('complete', 'v1')], storage);
  const h = harness(readActions(storage), {});
  expect(await replayActions(h.read, h.save, h.api, () => 2000)).toEqual({ sent: 3, conflicts: 0, interrupted: false });
  expect(h.sent).toEqual(['v1:start', 'v2:start', 'v1:complete']);
  expect(h.list).toEqual([]);
});

test('pressing twice queues once, and starting drops a call that was never sent', () => {
  const call = act('call');
  let list = addAction([], call);
  list = addAction(list, act('call'));
  expect(list).toEqual([call]);
  list = addAction(list, act('start'));
  expect(list.map((a) => a.type)).toEqual(['start']);
});

test('losing the connection again keeps the rest, still in order', async () => {
  const h = harness([act('start', 'v1'), act('start', 'v2'), act('start', 'v3')], {});
  const send = h.api.send;
  h.api.send = async (a) => {
    if (a.visitId === 'v2') throw new ApiError(0, 'Failed to fetch');
    return send(a);
  };
  const r = await replayActions(h.read, h.save, h.api, () => 2000);
  expect(r).toEqual({ sent: 1, conflicts: 0, interrupted: true });
  expect(h.list.map((a) => [a.visitId, a.status])).toEqual([['v2', 'pending'], ['v3', 'pending']]);
});

test('an action whose answer was lost is not sent twice', async () => {
  const h = harness([act('start', 'v1')], { v1: 'IN_SERVICE' });
  await replayActions(h.read, h.save, h.api, () => 2000);
  expect(h.sent).toEqual([]);
  expect(h.list).toEqual([]);
});

test('a visit someone else closed becomes a conflict, blocks its later steps and lets others through', async () => {
  const h = harness([act('start', 'v1'), act('complete', 'v1'), act('start', 'v2')], { v1: 'CANCELLED' });
  const r = await replayActions(h.read, h.save, h.api, () => 2000);
  expect(r).toEqual({ sent: 1, conflicts: 1, interrupted: false });
  expect(h.sent).toEqual(['v2:start']);
  expect(h.list.map((a) => a.status)).toEqual(['conflict', 'pending']);
  expect(h.list[0].problem).toContain('cancelled');
});

test('payment due on complete is a conflict staff can act on', async () => {
  const h = harness([act('complete', 'v1')], { v1: 'IN_SERVICE' });
  h.api.send = async () => {
    throw new ApiError(402, 'Payment required');
  };
  await replayActions(h.read, h.save, h.api, () => 2000);
  expect(h.list[0]).toMatchObject({ status: 'conflict', problem: expect.stringContaining('Payment') });
});

test('a server error or expired session keeps the action for later', async () => {
  for (const status of [500, 503, 401, 429]) {
    const h = harness([act('start', 'v1')], {});
    h.api.send = async () => {
      throw new ApiError(status, 'x');
    };
    expect((await replayActions(h.read, h.save, h.api, () => 2000)).interrupted).toBe(true);
    expect(h.list[0].status).toBe('pending');
  }
});

test('an old call asks before it goes out', () => {
  const call = act('call');
  expect(decideReplay(call, { currentState: 'WAITING' }, 1000 + CALL_STALE_MS + 1).kind).toBe('conflict');
  expect(decideReplay(call, { currentState: 'WAITING' }, 2000).kind).toBe('send');
  expect(decideReplay(call, { currentState: 'IN_SERVICE' }, 2000).kind).toBe('done');
});

test('no-show never overrides a customer who is being served', () => {
  expect(decideReplay(act('no-show'), { currentState: 'IN_SERVICE' }).kind).toBe('conflict');
});

test('the board shows pending actions without changing the server copy', () => {
  const visits = [{ id: 'v1', currentState: 'WAITING' }, { id: 'v2', currentState: 'WAITING' }];
  const out = overlayActions(visits, [act('start', 'v1')]);
  expect(out[0]).toMatchObject({ currentState: 'IN_SERVICE', pendingSync: [{ type: 'start' }] });
  expect(out[1]).toBe(visits[1]);
  expect(visits[0].currentState).toBe('WAITING');
  // Refused: back to what the server says, but still flagged.
  const refused = overlayActions(visits, [act('start', 'v1', { status: 'conflict' })]);
  expect(refused[0]).toMatchObject({ currentState: 'WAITING', pendingSync: [{ status: 'conflict' }] });
});
