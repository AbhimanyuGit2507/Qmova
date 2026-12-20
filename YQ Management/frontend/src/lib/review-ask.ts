/**
 * Whether to show the public Google review link after a customer rates a visit.
 * The score is deliberately not an input: every customer sees the same link,
 * whatever they rated. Asking only happy customers is review gating.
 */
export function shouldOfferGoogleReview(input: {
  enabled?: boolean;
  googleReviewUrl?: string | null;
}): boolean {
  return (
    input.enabled === true &&
    !!input.googleReviewUrl &&
    /^https?:\/\//i.test(input.googleReviewUrl)
  );
}
