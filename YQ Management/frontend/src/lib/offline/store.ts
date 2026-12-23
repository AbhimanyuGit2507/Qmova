import { useSyncExternalStore } from 'react';
import { isConnected, subscribeConnection } from './connection';
import {
  addAction,
  readActions,
  writeActions,
  type QueuedAction,
  type QueuedActionType,
} from './action-queue';
import { clearDeviceData, DEVICE_PREFIX, deviceStorage } from './device-cache';

type Listener = () => void;
const listeners = new Set<Listener>();
const NONE: QueuedAction[] = [];
let actions: QueuedAction[] | null = null;

const current = () => (actions ??= readActions());
const emit = () => listeners.forEach((l) => l());

export const getActions = (): QueuedAction[] => (actions = readActions());

export function setActions(next: QueuedAction[]): boolean {
  const saved = writeActions(next);
  actions = next.length ? next : NONE;
  emit();
  return saved;
}

/** False when this device cannot store the action, so the caller must not pretend it was kept. */
export function queueAction(type: QueuedActionType, visit: { id: string }, label: string): boolean {
  const before = getActions();
  const next = addAction(before, {
    id: crypto.randomUUID?.() ?? `${Date.now()}-${Math.random()}`,
    type,
    visitId: visit.id,
    label,
    createdAt: Date.now(),
    status: 'pending',
  });
  if (next === before) return true;
  if (!writeActions(next, deviceStorage())) return false;
  actions = next;
  emit();
  return true;
}

/** Puts a refused action back in line. Its clock restarts: staff just asked for it again. */
export const retryAction = (id: string) =>
  setActions(
    getActions().map((a) => (a.id === id ? { ...a, status: 'pending' as const, problem: undefined, createdAt: Date.now() } : a)),
  );

/** Accepts what the server says: the refused action goes, and so do later ones that relied on it. */
export function dropAction(id: string) {
  const target = getActions().find((a) => a.id === id);
  if (target) setActions(getActions().filter((a) => a.visitId !== target.visitId));
}

export function wipeDevice() {
  clearDeviceData();
  actions = NONE;
  emit();
  if (typeof caches !== 'undefined') {
    // Copies of API answers an older version of the service worker may have kept.
    void Promise.all(['cross-origin', 'apis'].map((name) => caches.delete(name))).catch(() => undefined);
  }
}

function subscribeActions(listener: Listener) {
  const onStorage = (e: StorageEvent) => {
    if (e.key !== null && !e.key.startsWith(DEVICE_PREFIX)) return;
    actions = null; // another tab changed it
    listener();
  };
  listeners.add(listener);
  window.addEventListener('storage', onStorage);
  return () => {
    listeners.delete(listener);
    window.removeEventListener('storage', onStorage);
  };
}

export const useQueuedActions = () => useSyncExternalStore(subscribeActions, current, () => NONE);
export const useConnected = () => useSyncExternalStore(subscribeConnection, isConnected, () => true);

// ── How old is what this screen shows? ───────────────────────────────────────

export interface Freshness {
  /** "the queue", "the calendar" */
  what: string;
  asOf: number | null;
  failed: boolean;
  retry: () => void;
}

const shown = new Map<string, Freshness>();
const freshListeners = new Set<Listener>();
let oldest: Freshness | null = null;

function recompute() {
  const list = [...shown.values()];
  const troubled = list.filter((f) => f.failed);
  const pool = troubled.length ? troubled : list;
  // The banner speaks for the whole screen, so it names the oldest part of it.
  const next = pool.reduce<Freshness | null>(
    (a, b) => (!a || (b.asOf ?? Infinity) < (a.asOf ?? Infinity) ? b : a),
    null,
  );
  oldest = next && {
    ...next,
    failed: troubled.length > 0,
    retry: () => [...shown.values()].forEach((f) => (f.failed ? f.retry() : undefined)),
  };
  freshListeners.forEach((l) => l());
}

export function reportFreshness(id: string, value: Freshness | null) {
  if (value) shown.set(id, value);
  else shown.delete(id);
  recompute();
}

export const useScreenFreshness = () =>
  useSyncExternalStore(
    (l) => {
      freshListeners.add(l);
      return () => freshListeners.delete(l);
    },
    () => oldest,
    () => null,
  );
