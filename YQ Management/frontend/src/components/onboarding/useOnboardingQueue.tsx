import React, { useEffect, useMemo, useState } from 'react';
import {
  ONBOARDING_ORDER,
  ONBOARDING_STEP_LABELS,
  describeProgress,
  resolveOnboarding,
  type OnboardingStatuses,
  type OnboardingStepId,
} from '../../lib/onboarding-queue';

/**
 * Runs the first-login dialog queue: exactly one step at a time, in
 * ONBOARDING_ORDER, waiting (rendering nothing) while a step's data is still
 * loading so dialogs never flash in and straight back out.
 */
export function useOnboardingQueue(statuses: OnboardingStatuses, held: boolean) {
  const resolution = resolveOnboarding(statuses, held);
  const [seen, setSeen] = useState<ReadonlySet<OnboardingStepId>>(() => new Set());

  const pendingKey = ONBOARDING_ORDER.filter((id) => statuses[id] === 'pending').join(',');
  useEffect(() => {
    if (!pendingKey) return;
    setSeen((prev) => {
      const next = new Set(prev);
      let changed = false;
      for (const id of pendingKey.split(',') as OnboardingStepId[]) {
        if (!next.has(id)) {
          next.add(id);
          changed = true;
        }
      }
      return changed ? next : prev;
    });
  }, [pendingKey]);

  const progress = useMemo(() => {
    const withPending = new Set(seen);
    if (pendingKey) (pendingKey.split(',') as OnboardingStepId[]).forEach((id) => withPending.add(id));
    return describeProgress(resolution.current, withPending);
  }, [resolution.current, seen, pendingKey]); // eslint-disable-line react-hooks/exhaustive-deps

  return { current: resolution.current, settled: resolution.settled, progress };
}

/** "Step 2 of 3 · Your plan" pill shown above whichever dialog is current. */
export function OnboardingStepBadge({
  current,
  progress,
}: {
  current: OnboardingStepId | null;
  progress: { index: number; total: number } | null;
}) {
  if (!current || !progress || progress.total < 2) return null;
  return (
    <div
      role="status"
      aria-live="polite"
      className="pointer-events-none fixed top-4 left-1/2 -translate-x-1/2 z-[10001] rounded-full bg-zinc-900/90 text-white text-xs font-semibold px-4 py-1.5 shadow-lg border border-white/10"
    >
      Step {progress.index} of {progress.total} &middot; {ONBOARDING_STEP_LABELS[current]}
    </div>
  );
}
