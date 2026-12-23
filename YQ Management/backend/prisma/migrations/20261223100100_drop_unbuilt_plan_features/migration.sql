-- Multi-zone voice routing and the priority SLA were listed on plans but never
-- built. Drop the flags so no plan card advertises them. No other key changes.
UPDATE "Plan"
SET "features" = "features" - 'multiZoneVoice' - 'prioritySla'
WHERE jsonb_typeof("features") = 'object'
  AND "features" ?| ARRAY['multiZoneVoice', 'prioritySla'];
