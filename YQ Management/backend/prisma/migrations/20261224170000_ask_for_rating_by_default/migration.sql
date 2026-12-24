-- New businesses ask for a rating after a visit. Existing ones keep their choice.
ALTER TABLE "Tenant" ALTER COLUMN "enableSmartReviews" SET DEFAULT true;
