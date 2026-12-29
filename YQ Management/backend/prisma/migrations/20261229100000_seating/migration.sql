-- CreateTable
CREATE TABLE "SeatingPlan" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "locationId" TEXT,
    "serviceId" TEXT,
    "code" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "subtitle" TEXT,
    "eventDate" DATE,
    "welcome" TEXT,
    "tableWord" TEXT NOT NULL DEFAULT 'Table',
    "showTablemates" BOOLEAN NOT NULL DEFAULT false,
    "checkIn" BOOLEAN NOT NULL DEFAULT true,
    "open" BOOLEAN NOT NULL DEFAULT true,
    "mapUrl" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "SeatingPlan_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SeatingTable" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "planId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "seats" INTEGER NOT NULL DEFAULT 10,
    "place" TEXT,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "SeatingTable_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SeatingGuest" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "planId" TEXT NOT NULL,
    "tableId" TEXT,
    "token" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "party" TEXT,
    "seat" TEXT,
    "extra" INTEGER NOT NULL DEFAULT 0,
    "note" TEXT,
    "arrivedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "SeatingGuest_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "SeatingPlan_code_key" ON "SeatingPlan"("code");

-- CreateIndex
CREATE INDEX "SeatingPlan_tenantId_idx" ON "SeatingPlan"("tenantId");

-- CreateIndex
CREATE INDEX "SeatingPlan_locationId_idx" ON "SeatingPlan"("locationId");

-- CreateIndex
CREATE INDEX "SeatingPlan_serviceId_idx" ON "SeatingPlan"("serviceId");

-- CreateIndex
CREATE INDEX "SeatingTable_tenantId_idx" ON "SeatingTable"("tenantId");

-- CreateIndex
CREATE UNIQUE INDEX "SeatingTable_planId_name_key" ON "SeatingTable"("planId", "name");

-- CreateIndex
CREATE UNIQUE INDEX "SeatingGuest_token_key" ON "SeatingGuest"("token");

-- CreateIndex
CREATE INDEX "SeatingGuest_planId_idx" ON "SeatingGuest"("planId");

-- CreateIndex
CREATE INDEX "SeatingGuest_tableId_idx" ON "SeatingGuest"("tableId");

-- CreateIndex
CREATE INDEX "SeatingGuest_tenantId_idx" ON "SeatingGuest"("tenantId");

-- AddForeignKey
ALTER TABLE "SeatingPlan" ADD CONSTRAINT "SeatingPlan_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SeatingPlan" ADD CONSTRAINT "SeatingPlan_locationId_fkey" FOREIGN KEY ("locationId") REFERENCES "Location"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SeatingPlan" ADD CONSTRAINT "SeatingPlan_serviceId_fkey" FOREIGN KEY ("serviceId") REFERENCES "Service"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SeatingTable" ADD CONSTRAINT "SeatingTable_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SeatingTable" ADD CONSTRAINT "SeatingTable_planId_fkey" FOREIGN KEY ("planId") REFERENCES "SeatingPlan"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SeatingGuest" ADD CONSTRAINT "SeatingGuest_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SeatingGuest" ADD CONSTRAINT "SeatingGuest_planId_fkey" FOREIGN KEY ("planId") REFERENCES "SeatingPlan"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SeatingGuest" ADD CONSTRAINT "SeatingGuest_tableId_fkey" FOREIGN KEY ("tableId") REFERENCES "SeatingTable"("id") ON DELETE SET NULL ON UPDATE CASCADE;


-- Row rules for the new tables.
DO $$
BEGIN
  PERFORM set_config('lock_timeout', '15s', true);
  PERFORM app_apply_tenant_policies();
END
$$;
