import { DEVICE_PREFIX, deviceStorage, MAX_AGE_MS, type StorageLike } from './device-cache.ts';
import { isConnectionError } from './connection.ts';

/**
 * Queue actions staff take without a connection. They are kept on the device in
 * the order they were made and sent in that order once the server answers.
 * Before each one is sent the visit is read again: if someone else already moved
 * it, the action waits for a person to decide instead of overwriting them.
 */
export type QueuedActionType = 'call' | 'start' | 'complete' | 'no-show';

export interface QueuedAction {
  id: string;
  type: QueuedActionType;
  visitId: string;
  /** Ticket number only: names stay out of the queue. */
  label: string;
  createdAt: number;
  status: 'pending' | 'conflict';
  /** Why it needs a person, in words staff can act on. */
  problem?: string;
}

export const ACTION_LABELS: Record<QueuedActionType, string> = {
  call: 'Call',
  start: 'Start',
  complete: 'Complete',
  'no-show': 'No-show',
};

const KEY = `${DEVICE_PREFIX}actions`;
/** Telling a customer "it is your turn" long after staff pressed Call does harm. */
export const CALL_STALE_MS = 10 * 60 * 1000;

const IN_SERVICE = ['IN_SERVICE', 'SERVING', 'IN_PROGRESS'];
const CLOSED = ['COMPLETED', 'CANCELLED', 'NO_SHOW', 'REJECTED', 'MISSED', 'ABANDONED'];

export function readActions(storage: StorageLike | null = deviceStorage()): QueuedAction[] {
  try {
    const list = JSON.parse(storage?.getItem(KEY) || '[]');
    return Array.isArray(list) ? list : [];
  } catch {
    return [];
  }
}

export function writeActions(actions: QueuedAction[], storage: StorageLike | null = deviceStorage()): boolean {
  if (!storage) return false;
  try {
    if (actions.length === 0) storage.removeItem(KEY);
    else storage.setItem(KEY, JSON.stringify(actions));
    return true;
  } catch {
    return false;
  }
}

/**
 * Adds an action. Pressing the same button twice adds nothing, and a call that
 * was never sent is dropped once the customer is being served or marked absent.
 */
export function addAction(actions: QueuedAction[], next: QueuedAction): QueuedAction[] {
  if (actions.some((a) => a.visitId === next.visitId && a.type === next.type)) return actions;
  const kept =
    next.type === 'call'
      ? actions
      : actions.filter((a) => !(a.visitId === next.visitId && a.type === 'call' && a.status === 'pending'));
  return [...kept, next];
}

interface VisitLike {
  id?: string;
  currentState?: string;
  status?: string;
  metadata?: unknown;
}

/** The visit as it will look once its waiting actions are sent. */
export function overlayActions<T extends VisitLike>(visits: T[], actions: QueuedAction[]): (T & { pendingSync?: QueuedAction[] })[] {
  if (actions.length === 0) return visits;
  const byVisit = new Map<string, QueuedAction[]>();
  for (const a of actions) byVisit.set(a.visitId, [...(byVisit.get(a.visitId) ?? []), a]);
  return visits.map((v) => {
    const mine = v.id ? byVisit.get(v.id) : undefined;
    if (!mine) return v;
    let out: T & { pendingSync?: QueuedAction[] } = { ...v, pendingSync: mine };
    for (const a of mine) {
      // A refused action is shown, but the board goes back to the server's state.
      if (a.status !== 'pending') continue;
      const at = new Date(a.createdAt).toISOString();
      if (a.type === 'call') {
        const meta = typeof out.metadata === 'object' && out.metadata ? out.metadata : {};
        out = { ...out, metadata: { ...meta, lastAnnouncedAt: at } };
      } else if (a.type === 'start') {
        out = { ...out, currentState: 'IN_SERVICE', serviceStart: at };
      } else if (a.type === 'complete') {
        out = { ...out, currentState: 'COMPLETED', completedAt: at };
      } else {
        out = { ...out, currentState: 'NO_SHOW' };
      }
    }
    return out;
  });
}

/** For the badge on a card: is something waiting to be sent, or was it refused? */
export function pendingState(visit: { pendingSync?: QueuedAction[] }): { refused: boolean } | null {
  if (!visit.pendingSync?.length) return null;
  return { refused: visit.pendingSync.some((a) => a.status === 'conflict') };
}

export type ReplayDecision = { kind: 'send' } | { kind: 'done' } | { kind: 'conflict'; problem: string };

const PLAIN_STATE: Record<string, string> = {
  COMPLETED: 'completed',
  CANCELLED: 'cancelled',
  NO_SHOW: 'marked as a no-show',
  MISSED: 'marked as missed',
};

/** Whether to send an action, given how the visit stands on the server now. */
export function decideReplay(action: QueuedAction, visit: VisitLike | null, now: number = Date.now()): ReplayDecision {
  if (!visit) return { kind: 'conflict', problem: 'This visit no longer exists.' };
  if (now - action.createdAt > MAX_AGE_MS) return { kind: 'conflict', problem: 'This is from an earlier shift.' };
  const state = visit.currentState || visit.status || '';
  const closed = CLOSED.includes(state);
  const elsewhere: ReplayDecision = {
    kind: 'conflict',
    problem: `Someone else already ${closed ? (PLAIN_STATE[state] ?? 'closed') : 'started'} this visit.`,
  };

  if (action.type === 'call') {
    const meta = visit.metadata as { lastAnnouncedAt?: string } | null | undefined;
    const calledAt = meta?.lastAnnouncedAt ? Date.parse(meta.lastAnnouncedAt) : NaN;
    if (calledAt >= action.createdAt) return { kind: 'done' };
    if (closed || IN_SERVICE.includes(state)) return { kind: 'done' };
    if (now - action.createdAt > CALL_STALE_MS) {
      return { kind: 'conflict', problem: 'This call is more than 10 minutes old. Call them now?' };
    }
    return { kind: 'send' };
  }
  if (action.type === 'start') {
    if (IN_SERVICE.includes(state)) return { kind: 'done' };
    return closed ? elsewhere : { kind: 'send' };
  }
  if (action.type === 'complete') {
    if (state === 'COMPLETED') return { kind: 'done' };
    return closed ? elsewhere : { kind: 'send' };
  }
  if (state === 'NO_SHOW') return { kind: 'done' };
  return closed || IN_SERVICE.includes(state) ? elsewhere : { kind: 'send' };
}

export interface ReplayApi {
  readVisit: (visitId: string) => Promise<VisitLike | null>;
  send: (action: QueuedAction) => Promise<unknown>;
}

export interface ReplayResult {
  sent: number;
  conflicts: number;
  /** The connection went again part-way: the rest is still waiting. */
  interrupted: boolean;
}

/**
 * Sends waiting actions one at a time, oldest first. `save` runs after every
 * step so a closed tab never sends the same action twice.
 */
export async function replayActions(
  read: () => QueuedAction[],
  save: (actions: QueuedAction[]) => void,
  api: ReplayApi,
  now: () => number = Date.now,
): Promise<ReplayResult> {
  const result: ReplayResult = { sent: 0, conflicts: 0, interrupted: false };
  const blocked = new Set(read().filter((a) => a.status === 'conflict').map((a) => a.visitId));

  for (const { id } of read().filter((a) => a.status === 'pending')) {
    const action = read().find((a) => a.id === id);
    // A later step means nothing until the earlier one for that visit is settled.
    if (!action || blocked.has(action.visitId)) continue;
    const refuse = (problem: string) => {
      blocked.add(action.visitId);
      result.conflicts += 1;
      save(read().map((a) => (a.id === id ? { ...a, status: 'conflict' as const, problem } : a)));
    };
    try {
      const decision = decideReplay(action, await api.readVisit(action.visitId), now());
      if (decision.kind === 'conflict') {
        refuse(decision.problem);
        continue;
      }
      if (decision.kind === 'send') {
        await api.send(action);
        result.sent += 1;
      }
      save(read().filter((a) => a.id !== id));
    } catch (err) {
      const status = (err as { status?: number } | null)?.status;
      if (isConnectionError(err) || status === undefined || status === 401 || status === 429 || status >= 500) {
        result.interrupted = true;
        return result;
      }
      refuse(
        status === 402
          ? 'Payment is still due. Open the visit to take it.'
          : status === 404
            ? 'This visit no longer exists.'
            : (err as Error).message || 'The server refused this.',
      );
    }
  }
  return result;
}
