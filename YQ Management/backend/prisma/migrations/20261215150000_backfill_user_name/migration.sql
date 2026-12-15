-- Signup stored the full name only in personalSettings. Copy it into User.name
-- for accounts that have none, so team lists show a name.
UPDATE "User"
SET "name" = NULLIF(BTRIM("personalSettings"->>'fullName'), '')
WHERE "name" IS NULL
  AND "personalSettings"->>'fullName' IS NOT NULL;
