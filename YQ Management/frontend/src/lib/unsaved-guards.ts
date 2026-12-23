import { useSyncExternalStore } from 'react';

/** Forms on screen that hold unsaved text, so a screen can ask before moving on. */
export interface UnsavedGuard {
  /** "clinical notes" */
  what: string;
  save: () => Promise<boolean>;
  discard: () => void;
}

const guards = new Map<string, UnsavedGuard>();
const listeners = new Set<() => void>();
let list: UnsavedGuard[] = [];
const NONE: UnsavedGuard[] = [];

function changed() {
  list = [...guards.values()];
  listeners.forEach((l) => l());
}

export function setGuard(id: string, guard: UnsavedGuard | null) {
  if (guard) guards.set(id, guard);
  else if (!guards.delete(id)) return;
  changed();
}

export const getGuards = () => list;

export const useUnsavedGuards = () =>
  useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    getGuards,
    () => NONE,
  );
