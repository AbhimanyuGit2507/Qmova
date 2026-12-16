-- Google accounts with no name: use the one on their staff record. (Names saved
-- in personalSettings were handled by 20261215150000/160000; the rest are
-- filled from Google at their next sign-in.)
UPDATE "User" u
SET "name" = (
  SELECT BTRIM(st."name") FROM "Staff" st
  WHERE st."userId" = u."id" AND st."tenantId" = u."tenantId"
    AND BTRIM(st."name") <> ''
  ORDER BY st."id" LIMIT 1
)
WHERE u."googleId" IS NOT NULL
  AND (u."name" IS NULL OR BTRIM(u."name") = '')
  AND EXISTS (
    SELECT 1 FROM "Staff" st
    WHERE st."userId" = u."id" AND st."tenantId" = u."tenantId"
      AND BTRIM(st."name") <> ''
  );
