-- CreateTable
CREATE TABLE "PaymentRequest" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "visitId" TEXT NOT NULL,
    "visitStepId" TEXT,
    "amount" INTEGER NOT NULL,
    "currency" TEXT NOT NULL DEFAULT 'ZAR',
    "description" TEXT,
    "askedById" TEXT,
    "paidAt" TIMESTAMP(3),
    "withdrawnAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "PaymentRequest_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "PaymentRequest_tenantId_createdAt_idx" ON "PaymentRequest"("tenantId", "createdAt");

-- CreateIndex
CREATE INDEX "PaymentRequest_visitId_idx" ON "PaymentRequest"("visitId");

-- CreateIndex
CREATE INDEX "PaymentRequest_visitStepId_idx" ON "PaymentRequest"("visitStepId");

-- AddForeignKey
ALTER TABLE "PaymentRequest" ADD CONSTRAINT "PaymentRequest_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PaymentRequest" ADD CONSTRAINT "PaymentRequest_visitId_fkey" FOREIGN KEY ("visitId") REFERENCES "Visit"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PaymentRequest" ADD CONSTRAINT "PaymentRequest_visitStepId_fkey" FOREIGN KEY ("visitStepId") REFERENCES "VisitStep"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Row rules for the new table.
DO $$
BEGIN
  PERFORM set_config('lock_timeout', '15s', true);
  PERFORM app_apply_tenant_policies();
END
$$;
