/**
 * Is the server reachable? The browser's own online flag only knows about the
 * network cable, so a request that gets no answer counts as "no connection"
 * too, and any answer clears it.
 */
type Listener = () => void;

const listeners = new Set<Listener>();
let reachable = true;

const browserOnline = () => typeof navigator === 'undefined' || navigator.onLine !== false;

function setReachable(next: boolean) {
  if (reachable === next) return;
  reachable = next;
  listeners.forEach((l) => l());
}

export const reportReachable = () => setReachable(true);
export const reportUnreachable = () => setReachable(false);

export const isConnected = () => reachable && browserOnline();

export function subscribeConnection(listener: Listener): () => void {
  listeners.add(listener);
  if (typeof window !== 'undefined') {
    window.addEventListener('online', listener);
    window.addEventListener('offline', listener);
  }
  return () => {
    listeners.delete(listener);
    if (typeof window !== 'undefined') {
      window.removeEventListener('online', listener);
      window.removeEventListener('offline', listener);
    }
  };
}

/** No answer at all, or a gateway saying the app behind it is down. */
export function isConnectionError(err: unknown): boolean {
  const e = err as { status?: unknown; name?: string } | null | undefined;
  if (!e) return false;
  if (e.name === 'AbortError') return true;
  return typeof e.status === 'number' && [0, 408, 502, 503, 504].includes(e.status);
}

/** Asks the server directly, so one slow or odd request does not decide alone. */
export async function checkConnection(healthUrl: string): Promise<void> {
  if (!browserOnline()) return;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 5000);
  try {
    const res = await fetch(healthUrl, { cache: 'no-store', credentials: 'omit', signal: controller.signal });
    setReachable(res.status < 500);
  } catch {
    setReachable(false);
  } finally {
    clearTimeout(timer);
  }
}
