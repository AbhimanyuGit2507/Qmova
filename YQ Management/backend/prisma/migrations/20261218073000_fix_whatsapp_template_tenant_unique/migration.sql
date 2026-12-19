-- DropIndex
DROP INDEX "WhatsAppTemplate_key_key";

-- CreateIndex
CREATE UNIQUE INDEX "WhatsAppTemplate_tenantId_key_key" ON "WhatsAppTemplate"("tenantId", "key");

