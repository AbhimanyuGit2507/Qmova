-- New flows charge after the service unless told otherwise. Existing rows keep
-- their setting.
ALTER TABLE "ServiceFlow" ALTER COLUMN "paymentTiming" SET DEFAULT 'CHECKOUT';
