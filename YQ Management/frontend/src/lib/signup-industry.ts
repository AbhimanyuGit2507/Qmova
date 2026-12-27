const KEY = 'qmova_signup_for';

/** Industry page → the kind of business to pre-select in sign-up. */
const KIND: Record<string, string> = {
  clinics: 'healthcare',
  hospitals: 'healthcare',
  salons: 'beauty_and_wellness',
  banks: 'finance_and_insurance',
  'repair-shops': 'automotive_and_mechanical',
  events: 'events_and_invitations',
  restaurants: 'food_and_beverage',
  retail: 'retail_and_commerce',
};

export const signupHref = (slug: string, plan?: string) =>
  `/register?for=${slug}${plan ? `&plan=${plan}` : ''}`;

/** `/register?for=salons`, kept while the person confirms their email. */
export function rememberSignupIndustry(slug: unknown): void {
  if (typeof slug !== 'string' || !KIND[slug]) return;
  try {
    window.localStorage.setItem(KEY, slug);
  } catch {
    /* private mode: they pick it themselves */
  }
}

export function storedSignupIndustry(): string | undefined {
  try {
    return KIND[window.localStorage.getItem(KEY) ?? ''];
  } catch {
    return undefined;
  }
}

export function clearSignupIndustry(): void {
  try {
    window.localStorage.removeItem(KEY);
  } catch {
    /* ignore */
  }
}
