-- Right to be forgotten: marks a customer whose personal data was anonymised.
ALTER TABLE "Customer" ADD COLUMN IF NOT EXISTS "erasedAt" TIMESTAMP(3);
