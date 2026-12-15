-- Follow-up to 20261215150000_backfill_user_name: also fill blank ('' or
-- whitespace) names. Idempotent; never touches a non-blank name; skips
-- personalSettings that is not a JSON object or has a blank/non-string fullName.
UPDATE "User"
SET "name" = BTRIM("personalSettings"->>'fullName')
WHERE ("name" IS NULL OR BTRIM("name") = '')
  AND jsonb_typeof("personalSettings"::jsonb) = 'object'
  AND jsonb_typeof("personalSettings"::jsonb->'fullName') = 'string'
  AND BTRIM("personalSettings"->>'fullName') <> '';
