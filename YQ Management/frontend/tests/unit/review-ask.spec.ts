import { test, expect } from '@playwright/test';
import { shouldOfferGoogleReview } from '../../src/lib/review-ask';

test.describe('shouldOfferGoogleReview', () => {
  test('offers the link whenever the workspace has it on and a valid link exists', () => {
    expect(
      shouldOfferGoogleReview({ enabled: true, googleReviewUrl: 'https://g.page/r/abc/review' }),
    ).toBe(true);
  });

  test('does not depend on the score: the decision takes no rating', () => {
    // A 1-star and a 5-star customer must see the same link, so rating is not an input.
    expect(shouldOfferGoogleReview.length).toBe(1);
    const withRating = { enabled: true, googleReviewUrl: 'https://g.page/r/abc/review', rating: 1 };
    expect(shouldOfferGoogleReview(withRating)).toBe(true);
  });

  test('offers nothing when switched off, missing, or not an http link', () => {
    expect(shouldOfferGoogleReview({ enabled: false, googleReviewUrl: 'https://g.page/r/abc' })).toBe(false);
    expect(shouldOfferGoogleReview({ enabled: true, googleReviewUrl: null })).toBe(false);
    expect(shouldOfferGoogleReview({ enabled: true, googleReviewUrl: 'javascript:alert(1)' })).toBe(false);
  });
});
