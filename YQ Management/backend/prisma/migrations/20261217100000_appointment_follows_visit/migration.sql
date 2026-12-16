-- Keeps a booking's Appointment row in step with the Visit linked to it.
-- A trigger, because visit state is written from many places (desk, queue,
-- journey steps, crons, payments, WhatsApp), several with updateMany.

CREATE OR REPLACE FUNCTION sync_appointment_from_visit() RETURNS trigger AS $$
DECLARE
  next_status "AppointmentStatus";
BEGIN
  IF TG_OP = 'DELETE' THEN
    -- An appointment left without its visit would hold the slot again.
    UPDATE "Appointment"
       SET status = 'REJECTED', "updatedAt" = (now() AT TIME ZONE 'utc')
     WHERE id = OLD."appointmentId"
       AND status NOT IN ('CANCELLED', 'NO_SHOW', 'MISSED', 'REJECTED', 'COMPLETED')
       AND NOT EXISTS (SELECT 1 FROM "Visit" v WHERE v."appointmentId" = OLD."appointmentId");
    RETURN OLD;
  END IF;

  IF NEW."appointmentId" IS NULL OR NEW."currentState" = OLD."currentState" THEN
    RETURN NEW;
  END IF;

  next_status := CASE
    WHEN NEW."currentState" = 'CHECKED_IN' THEN 'CHECKED_IN'
    WHEN NEW."currentState" = 'IN_SERVICE' THEN 'IN_PROGRESS'
    WHEN NEW."currentState" = 'COMPLETED' THEN 'COMPLETED'
    WHEN NEW."currentState" = 'NO_SHOW' THEN 'NO_SHOW'
    WHEN NEW."currentState" = 'MISSED' THEN 'MISSED'
    WHEN NEW."currentState" IN ('CANCELLED', 'ABANDONED') THEN 'CANCELLED'
    -- Payment settled, or a closed visit was brought back.
    WHEN NEW."currentState" IN ('SCHEDULED', 'CREATED', 'WAITING')
         AND OLD."currentState" IN ('PENDING_PAYMENT', 'CANCELLED', 'ABANDONED', 'NO_SHOW', 'MISSED') THEN 'SCHEDULED'
    ELSE NULL
  END;

  IF next_status IS NOT NULL THEN
    UPDATE "Appointment"
       -- Never paid: free the slot without counting as a customer cancellation.
       SET status = CASE
             WHEN next_status = 'CANCELLED' AND status = 'PENDING_VERIFICATION' THEN 'REJECTED'::"AppointmentStatus"
             ELSE next_status
           END,
           "updatedAt" = (now() AT TIME ZONE 'utc')
     WHERE id = NEW."appointmentId" AND status <> next_status;
  END IF;

  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS visit_appointment_sync ON "Visit";
CREATE TRIGGER visit_appointment_sync
  AFTER UPDATE OF "currentState" ON "Visit"
  FOR EACH ROW EXECUTE FUNCTION sync_appointment_from_visit();

DROP TRIGGER IF EXISTS visit_appointment_release ON "Visit";
CREATE TRIGGER visit_appointment_release
  AFTER DELETE ON "Visit"
  FOR EACH ROW WHEN (OLD."appointmentId" IS NOT NULL)
  EXECUTE FUNCTION sync_appointment_from_visit();
