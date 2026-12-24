-- The South African bank account was also saved as the Stripe account.
UPDATE "TenantPaymentAccount"
SET "connectedAccountId" = NULL, "chargesEnabled" = false, "payoutsEnabled" = false
WHERE "connectedAccountId" = "paystackSubaccountCode";
