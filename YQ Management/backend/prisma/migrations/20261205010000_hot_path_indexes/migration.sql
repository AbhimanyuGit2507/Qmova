-- Slot capacity checks and the day schedule filter visits by service/tenant and time.
CREATE INDEX IF NOT EXISTS "Visit_serviceId_scheduledTime_idx" ON "Visit"("serviceId", "scheduledTime");
CREATE INDEX IF NOT EXISTS "Visit_tenantId_scheduledTime_idx" ON "Visit"("tenantId", "scheduledTime");
-- Customer lookup by phone (booking, WhatsApp, kiosk).
CREATE INDEX IF NOT EXISTS "Customer_tenantId_phone_idx" ON "Customer"("tenantId", "phone");
-- Outbox relay polls pending events oldest first.
CREATE INDEX IF NOT EXISTS "OutboxEvent_status_createdAt_idx" ON "OutboxEvent"("status", "createdAt");
