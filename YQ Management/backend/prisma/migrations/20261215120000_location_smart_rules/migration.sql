-- Branch automation switches (Smart Rules). Null means every rule is off.
ALTER TABLE "Location" ADD COLUMN "smartRules" JSONB;
