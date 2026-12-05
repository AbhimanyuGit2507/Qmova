-- Clinical notes and prescriptions must not be deleted along with a visit.
ALTER TABLE "ClinicalNote" DROP CONSTRAINT IF EXISTS "ClinicalNote_visitId_fkey";
ALTER TABLE "ClinicalNote" ADD CONSTRAINT "ClinicalNote_visitId_fkey" FOREIGN KEY ("visitId") REFERENCES "Visit"("id") ON DELETE NO ACTION ON UPDATE CASCADE;
ALTER TABLE "Prescription" DROP CONSTRAINT IF EXISTS "Prescription_visitId_fkey";
ALTER TABLE "Prescription" ADD CONSTRAINT "Prescription_visitId_fkey" FOREIGN KEY ("visitId") REFERENCES "Visit"("id") ON DELETE NO ACTION ON UPDATE CASCADE;
