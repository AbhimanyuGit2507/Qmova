-- Default lines were called "<service>'s queue"; they now carry the service's
-- own name. Only a line still named exactly that after a service it serves.
UPDATE "Queue" q
SET "name" = s."name"
FROM "_QueueToService" qs
JOIN "Service" s ON s."id" = qs."B"
WHERE qs."A" = q."id"
  AND s."tenantId" = q."tenantId"
  AND q."name" = s."name" || '''s queue';
