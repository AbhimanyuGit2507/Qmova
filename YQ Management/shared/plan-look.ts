/** What a business may change about how it looks to its customers, and what it chose. */

export interface PlanLook {
  /** Own logo, colours and page style. */
  customBranding: boolean;
  /** May take "Powered by Qmova" away. */
  whiteLabeling: boolean;
}

interface PlanSource {
  customPortalDomainStatus?: string | null;
  subscriptions?: {
    status?: string | null;
    metadata?: unknown;
    plan?: { features?: unknown } | null;
  } | null;
}

const asObject = (value: unknown): Record<string, unknown> => {
  if (typeof value === 'string') {
    try {
      return asObject(JSON.parse(value));
    } catch {
      return {};
    }
  }
  return value && typeof value === 'object' ? (value as Record<string, unknown>) : {};
};

/** The features of the plan, with what was added or taken away for this one business. */
export const planFeaturesOf = (tenant: PlanSource | null | undefined): Record<string, unknown> => ({
  ...asObject(tenant?.subscriptions?.plan?.features),
  ...asObject(asObject(tenant?.subscriptions?.metadata).customFeatures),
});

export function planLook(tenant: PlanSource | null | undefined): PlanLook {
  const features = planFeaturesOf(tenant);
  const customBranding =
    features.customBranding === true ||
    (tenant?.subscriptions?.status === 'TRIAL' && features.customBranding !== false);
  return {
    customBranding,
    whiteLabeling:
      customBranding || features.whiteLabeling === true || tenant?.customPortalDomainStatus === 'VERIFIED',
  };
}

/** Ratings, the Google review link and the alerts about poor visits start at Growth. */
export const ratingsInPlan = (tenant: PlanSource | null | undefined): boolean => {
  const inPlan = planFeaturesOf(tenant).reviewAuditing;
  return inPlan === true || (tenant?.subscriptions?.status === 'TRIAL' && inPlan !== false);
};

/** Whether customers of this business are asked how the visit went. */
export const asksForRatings = (
  tenant: (PlanSource & { enableSmartReviews?: boolean | null }) | null | undefined,
): boolean => Boolean(tenant?.enableSmartReviews) && ratingsInPlan(tenant);

/** The switch "Hide Powered by Qmova". On until the business turns it off. */
export const wantsNoBadge = (customerExperience: unknown): boolean =>
  asObject(asObject(customerExperience).portal).whiteLabelEnabled !== false;

export const showsPoweredBy = (
  look: Partial<PlanLook> | null | undefined,
  customerExperience: unknown,
): boolean => !(look?.whiteLabeling === true && wantsNoBadge(customerExperience));
