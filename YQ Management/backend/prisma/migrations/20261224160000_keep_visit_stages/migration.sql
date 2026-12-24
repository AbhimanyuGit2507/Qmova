-- Removing a stage, a journey or a template used to delete that stage from
-- every visit that went through it. A removed stage is now let go of by its
-- journey and stays for as long as a visit refers to it.
ALTER TABLE "FlowStepTemplate" ALTER COLUMN "flowId" DROP NOT NULL;

ALTER TABLE "FlowStepTemplate" DROP CONSTRAINT IF EXISTS "FlowStepTemplate_flowId_fkey";
ALTER TABLE "FlowStepTemplate" ADD CONSTRAINT "FlowStepTemplate_flowId_fkey"
  FOREIGN KEY ("flowId") REFERENCES "ServiceFlow"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "VisitStep" DROP CONSTRAINT IF EXISTS "VisitStep_templateStepId_fkey";
ALTER TABLE "VisitStep" ADD CONSTRAINT "VisitStep_templateStepId_fkey"
  FOREIGN KEY ("templateStepId") REFERENCES "FlowStepTemplate"("id")
  ON DELETE RESTRICT ON UPDATE CASCADE NOT VALID;
-- Some databases hold visit stages whose template is already gone.
DO $$ BEGIN
  ALTER TABLE "VisitStep" VALIDATE CONSTRAINT "VisitStep_templateStepId_fkey";
EXCEPTION WHEN foreign_key_violation THEN
  RAISE NOTICE 'VisitStep_templateStepId_fkey left NOT VALID: orphan VisitStep rows exist';
END $$;
