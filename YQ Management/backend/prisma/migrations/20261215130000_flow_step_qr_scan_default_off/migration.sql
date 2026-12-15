-- New stages no longer require a QR scan before Start. Existing stages keep their value.
ALTER TABLE "FlowStepTemplate" ALTER COLUMN "requiresQrScan" SET DEFAULT false;
