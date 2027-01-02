-- CreateIndex
CREATE INDEX "Appointment_staffId_scheduledStart_idx" ON "Appointment"("staffId", "scheduledStart");

-- CreateIndex
CREATE INDEX "Appointment_tenantId_updatedAt_idx" ON "Appointment"("tenantId", "updatedAt");

-- CreateIndex
CREATE INDEX "Visit_appointmentId_idx" ON "Visit"("appointmentId");

-- CreateIndex
CREATE INDEX "Visit_assignedStaffId_scheduledTime_idx" ON "Visit"("assignedStaffId", "scheduledTime");

-- CreateIndex
CREATE INDEX "Visit_queueId_currentState_completedAt_idx" ON "Visit"("queueId", "currentState", "completedAt");

-- CreateIndex
CREATE INDEX "Visit_serviceId_completedAt_idx" ON "Visit"("serviceId", "completedAt");

-- CreateIndex
CREATE INDEX "VisitStep_status_deferredUntil_idx" ON "VisitStep"("status", "deferredUntil");

-- CreateIndex
CREATE INDEX "VisitStep_status_expiresAt_idx" ON "VisitStep"("status", "expiresAt");

-- CreateIndex
CREATE INDEX "BookingPayment_tenantId_createdAt_idx" ON "BookingPayment"("tenantId", "createdAt");

-- CreateIndex
CREATE INDEX "BookingPayment_status_createdAt_idx" ON "BookingPayment"("status", "createdAt");

