import { useEffect, useState } from 'react';

/**
 * The current time in milliseconds, refreshed on an interval. Use it for
 * "waited 12m" style labels so they stay correct without every component
 * calling `Date.now()` while it renders.
 */
export function useNow(intervalMs = 30_000): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const id = window.setInterval(() => setNow(Date.now()), intervalMs);
    return () => window.clearInterval(id);
  }, [intervalMs]);
  return now;
}
