import { parseSignupPlan, type SignupPlanTier } from '@yq/shared';

const KEY = 'qmova_signup_plan';

/**
 * The plan a visitor picked on /pricing (`/register?plan=growth`). Kept in
 * localStorage so it survives the email code step, Google sign-in and the
 * onboarding wizard; saved to the user's settings when onboarding finishes.
 */
export function rememberSignupPlan(value: unknown): SignupPlanTier | null {
  const tier = parseSignupPlan(value);
  if (tier && typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(KEY, tier);
    } catch {
      /* private mode: the ?plan= query still carries it */
    }
  }
  return tier;
}

export function storedSignupPlan(): SignupPlanTier | null {
  if (typeof window === 'undefined') return null;
  try {
    return parseSignupPlan(window.localStorage.getItem(KEY));
  } catch {
    return null;
  }
}

export function clearSignupPlan(): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.removeItem(KEY);
  } catch {
    /* ignore */
  }
}

export const SIGNUP_PLAN_LABELS: Record<SignupPlanTier, string> = {
  basic: 'Basic',
  growth: 'Growth',
  plus: 'Plus',
  enterprise: 'Enterprise',
};
