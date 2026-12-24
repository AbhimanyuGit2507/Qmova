-- Visit records are medical/service records: deleting a visit must not take
-- them along silently (same rule as ClinicalNote and Prescription).
ALTER TABLE "VisitRecord" DROP CONSTRAINT "VisitRecord_visitId_fkey";
ALTER TABLE "VisitRecord" ADD CONSTRAINT "VisitRecord_visitId_fkey"
  FOREIGN KEY ("visitId") REFERENCES "Visit"("id") ON DELETE NO ACTION ON UPDATE CASCADE;

ALTER TABLE "PatientMedicalProfile" ADD COLUMN "details" JSONB,
  ADD COLUMN "updatedByUserId" TEXT;

CREATE TABLE "ClinicalRecordVersion" (
  "id" TEXT NOT NULL,
  "tenantId" TEXT NOT NULL,
  "customerId" TEXT NOT NULL,
  "visitId" TEXT,
  "recordType" TEXT NOT NULL,
  "recordId" TEXT NOT NULL,
  "snapshot" JSONB NOT NULL,
  "authorUserId" TEXT,
  "authorStaffId" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "ClinicalRecordVersion_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "ClinicalRecordVersion_tenantId_recordId_createdAt_idx" ON "ClinicalRecordVersion"("tenantId", "recordId", "createdAt");
CREATE INDEX "ClinicalRecordVersion_tenantId_customerId_idx" ON "ClinicalRecordVersion"("tenantId", "customerId");
ALTER TABLE "ClinicalRecordVersion" ADD CONSTRAINT "ClinicalRecordVersion_tenantId_fkey"
  FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE CASCADE ON UPDATE CASCADE;

CREATE TABLE "ClinicalAccessLog" (
  "id" TEXT NOT NULL,
  "tenantId" TEXT NOT NULL,
  "customerId" TEXT,
  "visitId" TEXT,
  "action" TEXT NOT NULL,
  "resource" TEXT NOT NULL,
  "userId" TEXT,
  "staffId" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "ClinicalAccessLog_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "ClinicalAccessLog_tenantId_createdAt_idx" ON "ClinicalAccessLog"("tenantId", "createdAt");
CREATE INDEX "ClinicalAccessLog_tenantId_customerId_createdAt_idx" ON "ClinicalAccessLog"("tenantId", "customerId", "createdAt");
ALTER TABLE "ClinicalAccessLog" ADD CONSTRAINT "ClinicalAccessLog_tenantId_fkey"
  FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE CASCADE ON UPDATE CASCADE;
