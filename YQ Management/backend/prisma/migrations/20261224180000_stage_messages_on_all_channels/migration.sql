-- The stage editor used to save "browser alert only" by itself, so customers
-- never heard about stages set to notify them. Nobody chose that; clear it.
UPDATE "FlowStepTemplate"
SET "notificationRules" = NULL
WHERE "notificationRules" = '{"channelsEnabled": {"email": false, "webPush": true, "whatsapp": false, "liveSocket": true}, "waterfallCondition": "ONLY_IF_TAB_DISCONNECTED"}'::jsonb;
