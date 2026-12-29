-- AlterTable
ALTER TABLE "SeatingPlan" ADD COLUMN     "color" TEXT,
ADD COLUMN     "coverUrl" TEXT,
ADD COLUMN     "findBy" TEXT NOT NULL DEFAULT 'name',
ADD COLUMN     "hostToken" TEXT,
ADD COLUMN     "kind" TEXT NOT NULL DEFAULT 'wedding',
ADD COLUMN     "meals" TEXT[] DEFAULT ARRAY[]::TEXT[],
ADD COLUMN     "replies" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "replyBy" DATE,
ADD COLUMN     "showBusiness" BOOLEAN NOT NULL DEFAULT true,
ADD COLUMN     "tablesLater" BOOLEAN NOT NULL DEFAULT false;

-- AlterTable
ALTER TABLE "SeatingGuest" ADD COLUMN     "diet" TEXT,
ADD COLUMN     "extraMeals" TEXT[] DEFAULT ARRAY[]::TEXT[],
ADD COLUMN     "invitedAt" TIMESTAMP(3),
ADD COLUMN     "mayBring" INTEGER,
ADD COLUMN     "meal" TEXT,
ADD COLUMN     "phone" TEXT,
ADD COLUMN     "readyAt" TIMESTAMP(3),
ADD COLUMN     "ref" TEXT,
ADD COLUMN     "repliedAt" TIMESTAMP(3),
ADD COLUMN     "reply" TEXT;

-- CreateIndex
CREATE UNIQUE INDEX "SeatingPlan_hostToken_key" ON "SeatingPlan"("hostToken");

-- CreateIndex
CREATE UNIQUE INDEX "SeatingGuest_planId_ref_key" ON "SeatingGuest"("planId", "ref");

