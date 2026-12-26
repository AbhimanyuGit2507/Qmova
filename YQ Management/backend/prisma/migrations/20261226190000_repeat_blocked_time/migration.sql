ALTER TABLE "BlockOff" ADD COLUMN "repeatId" TEXT;
CREATE INDEX "BlockOff_repeatId_idx" ON "BlockOff"("repeatId");
