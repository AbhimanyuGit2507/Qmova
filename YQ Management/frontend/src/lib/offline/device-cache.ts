/**
 * The last board each screen showed, kept on this device so a reload without a
 * connection still has something to work from.
 *
 * What is stored is picked field by field (see `boardVisit`): never tokens,
 * contact details, notes or anything clinical. Entries belong to one person in
 * one workspace, expire after a shift, and are wiped at sign-out and when the
 * workspace changes.
 */
import { URGENT_PRIORITY } from '@yq/shared';

export interface StorageLike {
  readonly length: number;
  key(index: number): string | null;
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

export interface CachedEntry<T> {
  savedAt: number;
  data: T;
}

export const DEVICE_PREFIX = 'qmova.device.';
export const MAX_AGE_MS = 12 * 60 * 60 * 1000;
const SCOPE_KEY = `${DEVICE_PREFIX}scope`;

export function deviceStorage(): StorageLike | null {
  try {
    return typeof window === 'undefined' ? null : window.localStorage;
  } catch {
    return null; // storage blocked by the browser
  }
}

export function clearDeviceData(storage: StorageLike | null = deviceStorage()): void {
  if (!storage) return;
  const keys: string[] = [];
  for (let i = 0; i < storage.length; i++) {
    const key = storage.key(i);
    if (key?.startsWith(DEVICE_PREFIX)) keys.push(key);
  }
  keys.forEach((k) => storage.removeItem(k));
}

export const scopeOf = (user: { id?: string; userId?: string; tenantId?: string } | null | undefined) =>
  user?.tenantId && (user.id || user.userId) ? `${user.tenantId}:${user.id || user.userId}` : null;

/** Call when we know who is signed in. Anything another person or workspace left behind is wiped. */
export function claimDevice(scope: string, storage: StorageLike | null = deviceStorage()): boolean {
  if (!storage) return false;
  const previous = storage.getItem(SCOPE_KEY);
  if (previous === scope) return false;
  clearDeviceData(storage);
  try {
    storage.setItem(SCOPE_KEY, scope);
  } catch {
    /* storage full: nothing will be cached */
  }
  return previous !== null;
}

export const deviceScope = (storage: StorageLike | null = deviceStorage()) => storage?.getItem(SCOPE_KEY) ?? null;

export function saveEntry<T>(
  name: string,
  data: T,
  savedAt: number = Date.now(),
  storage: StorageLike | null = deviceStorage(),
): void {
  try {
    storage?.setItem(`${DEVICE_PREFIX}board.${name}`, JSON.stringify({ savedAt, data }));
  } catch {
    /* storage full or blocked: the screen still works, it just has no copy for later */
  }
}

export function readEntry<T>(
  name: string,
  now: number = Date.now(),
  storage: StorageLike | null = deviceStorage(),
): CachedEntry<T> | null {
  const key = `${DEVICE_PREFIX}board.${name}`;
  try {
    const raw = storage?.getItem(key);
    if (!raw) return null;
    const entry = JSON.parse(raw) as CachedEntry<T>;
    if (typeof entry?.savedAt !== 'number' || now - entry.savedAt > MAX_AGE_MS) {
      storage?.removeItem(key);
      return null;
    }
    return entry;
  } catch {
    return null;
  }
}

// ── What may be stored ───────────────────────────────────────────────────────

type Row = Record<string, unknown>;
const isRow = (v: unknown): v is Row => typeof v === 'object' && v !== null && !Array.isArray(v);

function pick(source: unknown, keys: readonly string[]): Row | undefined {
  if (!isRow(source)) return undefined;
  const out: Row = {};
  for (const k of keys) if (source[k] !== undefined) out[k] = source[k];
  return out;
}

const VISIT_FIELDS = [
  'id', 'displayId', 'ticketNumber', 'tokenNumber', 'currentState', 'status', 'source', 'bookingSource', '_type',
  'serviceId', 'locationId', 'queueId', 'appointmentId', 'staffId', 'resourceId', 'customerId', 'currentStepId', 'customerName',
  'accompanyingGuests', 'createdAt', 'updatedAt', 'waitingStart', 'checkInTime', 'checkedInAt', 'arrivalTime',
  'actualArrival', 'serviceStart', 'completedAt', 'scheduledTime', 'scheduledStart', 'scheduledEnd', 'forMe',
] as const;
const STEP_FIELDS = ['id', 'name', 'status', 'type', 'stepOrder', 'templateStepId', 'activatedAt', 'completedAt'] as const;
const SERVICE_FIELDS = ['id', 'name', 'expectedDuration', 'emaExpectedDuration', 'durationMins', 'department'] as const;
const NAMED = ['id', 'name'] as const;

/** A visit or booking reduced to what a queue board shows. */
export function boardVisit(visit: unknown): Row {
  const v = isRow(visit) ? visit : {};
  // Marked, so no form treats the parts left out (notes, contacts) as empty.
  const out: Row = { ...pick(v, VISIT_FIELDS), deviceCopy: true };
  // Large values encode a clinical triage level: keep only "goes first".
  if (typeof v.priority === 'number') out.priority = Math.min(v.priority, URGENT_PRIORITY);
  if (isRow(v.customer)) out.customer = pick(v.customer, ['name']);
  if (isRow(v.service)) out.service = pick(v.service, SERVICE_FIELDS);
  if (isRow(v.location)) out.location = pick(v.location, NAMED);
  const meta = isRow(v.metadata) ? v.metadata : undefined;
  if (meta) {
    const late = isRow(meta.runningLate) ? pick(meta.runningLate, ['minutes']) : undefined;
    out.metadata = { ...pick(meta, ['lastAnnouncedAt']), ...(late ? { runningLate: late } : {}) };
  }
  const steps = Array.isArray(v.visitSteps) ? v.visitSteps : Array.isArray(v.steps) ? v.steps : null;
  if (steps) {
    out.visitSteps = steps.filter(isRow).map((s) => ({
      ...pick(s, STEP_FIELDS),
      ...(isRow(s.templateStep) ? { templateStep: pick(s.templateStep, ['id', 'name', 'requiresQrScan']) } : {}),
    }));
  }
  return out;
}

export const boardVisits = (list: unknown): Row[] => (Array.isArray(list) ? list.map(boardVisit) : []);

/** Waiting lines, without the people in them. */
export const boardQueues = (list: unknown): Row[] =>
  (Array.isArray(list) ? list : []).filter(isRow).map((q) => ({
    ...pick(q, ['id', 'name', 'status', 'locationId', 'closedBecause']),
    services: boardServices(q.services),
    ...(isRow(q.location) ? { location: pick(q.location, NAMED) } : {}),
  }));

export const boardServices = (list: unknown): Row[] =>
  (Array.isArray(list) ? list : []).filter(isRow).map((s) => pick(s, [...SERVICE_FIELDS, 'isArchived']) as Row);

const LOCATION_FIELDS = ['id', 'name', 'timezone', 'slug', 'status'] as const;

/** Enough of the workspace to draw the screens: no keys, contacts or billing. */
export function deviceTenant(tenant: unknown): Row | null {
  const t = pick(tenant, [
    'id', 'name', 'businessType', 'industry', 'currency', 'timezone', 'subdomain', 'logoUrl', 'primaryColor',
    'whatsappConnected', 'staffViewLayout',
  ]);
  if (!t) return null;
  const locations = (tenant as Row).locations;
  if (Array.isArray(locations)) t.locations = locations.map((l) => pick(l, LOCATION_FIELDS)).filter(Boolean);
  return t;
}

/** Who is signed in, without tokens or contact details. */
export function deviceUser(user: unknown): Row | null {
  return (
    pick(user, [
      'id', 'userId', 'tenantId', 'role', 'name', 'staffId', 'allowedPages', 'allowedLocationIds', 'allowedServiceIds',
      'isDemo', 'branchScope',
    ]) ?? null
  );
}
