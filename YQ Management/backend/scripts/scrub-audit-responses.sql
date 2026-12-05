-- One-off, run by hand after deploying the audit redaction change.
--
-- Before that change the audit log stored the full response body of every
-- write request, and those bodies could include API keys, tokens and clinical
-- fields. New entries are redacted when they are written; this removes the
-- stored response from entries written earlier. The request body, action,
-- resource, status and timings are kept.
--
-- It cannot be undone. Take a backup first, and check the count it reports:
--   SELECT count(*) FROM "AuditLog" WHERE details ? 'response';
UPDATE "AuditLog"
SET details = details - 'response'
WHERE details ? 'response';
