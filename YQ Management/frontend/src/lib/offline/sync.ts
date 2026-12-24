import { fetchApi, getBackendUrl } from '../api';
import { checkConnection, isConnected, isConnectionError } from './connection';
import { replayActions, type QueuedAction, type ReplayResult } from './action-queue';
import { getActions, queueAction, setActions } from './store';

const REQUESTS: Record<QueuedAction['type'], (visitId: string) => Promise<unknown>> = {
  call: (id) => fetchApi(`/visits/${id}/announce`, { method: 'POST' }),
  start: (id) => fetchApi(`/visits/${id}/start`, { method: 'POST' }),
  complete: (id) =>
    fetchApi(`/visits/${id}/complete`, {
      method: 'POST',
      // Nobody is at the screen any more to take the money: the front desk does.
      body: JSON.stringify({ sendToPay: true, forceComplete: true }),
    }),
  'no-show': (id) =>
    fetchApi(`/visits/${id}/no-show`, {
      method: 'POST',
      body: JSON.stringify({ reason: 'Customer did not arrive (marked while offline)' }),
    }),
};

const readVisit = (id: string) =>
  fetchApi(`/visits/${id}`, { expectedStatuses: [404] }).catch((err) => {
    if (err?.status === 404) return null;
    throw err;
  });

const run = () => replayActions(getActions, setActions, { readVisit, send: (a) => REQUESTS[a.type](a.visitId) });

let running: Promise<ReplayResult | null> | null = null;

/** Sends what is waiting. Only one tab at a time, so nothing goes out twice. */
export function flushActions(): Promise<ReplayResult | null> {
  if (running) return running;
  if (!isConnected() || !getActions().some((a) => a.status === 'pending')) return Promise.resolve(null);
  const inTurn = async (): Promise<ReplayResult | null> => {
    if (!('locks' in navigator)) return run();
    return await navigator.locks.request('qmova-offline-actions', { ifAvailable: true }, (lock) => (lock ? run() : null));
  };
  running = inTurn().finally(() => {
    running = null;
  });
  return running;
}

export const probeServer = () => checkConnection(`${getBackendUrl()}/health`);

export async function syncNow() {
  await probeServer();
  return flushActions();
}

export type SendResult<T> = { queued: false; result: T } | { queued: true };

/**
 * Sends a queue action now, or keeps it on this device when there is no answer.
 * An action for a visit that already has one waiting joins the line behind it,
 * so they always arrive in the order staff pressed them.
 */
export async function sendOrQueue<T>(
  type: QueuedAction['type'],
  visit: { id: string },
  label: string,
  send: () => Promise<T>,
): Promise<SendResult<T>> {
  if (isConnected() && !getActions().some((a) => a.visitId === visit.id)) {
    try {
      return { queued: false, result: await send() };
    } catch (err) {
      if (!isConnectionError(err)) throw err;
    }
  }
  if (!queueAction(type, visit, label)) {
    throw new Error('No connection, and this device cannot save the change. Please try again when you are back online.');
  }
  return { queued: true };
}

export const QUEUED_NOTE = 'No connection. Saved on this device and sent when you are back online.';
