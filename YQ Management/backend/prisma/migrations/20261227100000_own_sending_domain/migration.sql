-- AlterTable
ALTER TABLE "tenant_email_settings" ADD COLUMN     "domain_added_at" TIMESTAMP(3),
ADD COLUMN     "domain_checked_at" TIMESTAMP(3),
ADD COLUMN     "domain_not_included_since" TIMESTAMP(3),
ADD COLUMN     "own_sender_error" TEXT,
ADD COLUMN     "own_sender_error_at" TIMESTAMP(3);
