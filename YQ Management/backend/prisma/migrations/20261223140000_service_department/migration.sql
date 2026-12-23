-- Optional grouping for larger sites, e.g. "Radiology". Null = not grouped.
ALTER TABLE "Service" ADD COLUMN "department" TEXT;
CREATE INDEX "Service_tenantId_department_idx" ON "Service"("tenantId", "department");
