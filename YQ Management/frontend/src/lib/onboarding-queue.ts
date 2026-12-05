/**
 * First-login dialog queue (pure logic). Only one onboarding dialog is ever
 * shown, in a fixed order. A step reports one of:
 *  - 'unknown'  data needed to decide is still loading -> queue waits (no flash)
 *  - 'pending'  needs to be shown
 *  - 'done'     nothing to show (already seen / not applicable)
 */

export type OnboardingStepId = 'welcome' | 'plan' | 'policies' | 'queue-migration';
export type OnboardingStepStatus = 'unknown' | 'pending' | 'done';

export const ONBOARDING_ORDER: OnboardingStepId[] = ['welcome', 'plan', 'policies', 'queue-migration'];

export const ONBOARDING_STEP_LABELS: Record<OnboardingStepId, string> = {
  welcome: 'Welcome',
  plan: 'Your plan',
  policies: 'Terms & privacy',
  'queue-migration': 'Queue setup',
};

export type OnboardingStatuses = Record<OnboardingStepId, OnboardingStepStatus>;

export interface OnboardingResolution {
  /** Step to render now, or null. */
  current: OnboardingStepId | null;
  /** True once every step is 'done' (safe to start the product tour). */
  settled: boolean;
}

/**
 * @param held a blocking gate (e.g. plan paywall) is on screen; show nothing.
 */
export function resolveOnboarding(statuses: OnboardingStatuses, held = false): OnboardingResolution {
  if (held) return { current: null, settled: false };
  for (const id of ONBOARDING_ORDER) {
    const s = statuses[id];
    if (s === 'unknown') return { current: null, settled: false };
    if (s === 'pending') return { current: id, settled: false };
  }
  return { current: null, settled: true };
}

/** Position of `current` among the steps that were (or are) pending this session. */
export function describeProgress(
  current: OnboardingStepId | null,
  seen: ReadonlySet<OnboardingStepId>
): { index: number; total: number } | null {
  if (!current) return null;
  const set = new Set(seen);
  set.add(current);
  const ordered = ONBOARDING_ORDER.filter((id) => set.has(id));
  return { index: ordered.indexOf(current) + 1, total: ordered.length };
}

export function planWelcomeStorageKey(planName: string | null | undefined, status: string | null | undefined): string {
  return `plan_welcomed_none_${planName}_${status}`;
}
