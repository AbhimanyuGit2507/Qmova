-- Emails follow the logo and colour of the customer pages unless a business
-- chose its own. Until now every business had these two colours filled in.
ALTER TABLE "tenant_email_settings" ALTER COLUMN "brand_color" DROP DEFAULT;
ALTER TABLE "tenant_email_settings" ALTER COLUMN "accent_color" DROP DEFAULT;
UPDATE "tenant_email_settings" SET "brand_color" = NULL WHERE UPPER("brand_color") = '#4E8C3E';
UPDATE "tenant_email_settings" SET "accent_color" = NULL WHERE UPPER("accent_color") = '#D16838';
