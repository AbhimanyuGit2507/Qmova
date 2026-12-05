-- CreateEnum
CREATE TYPE "MembershipScope" AS ENUM ('ALL_BRANCHES', 'SELECTED');

-- CreateEnum
CREATE TYPE "MembershipStatus" AS ENUM ('ACTIVE', 'SUSPENDED');

-- CreateTable
CREATE TABLE "Membership" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "role" "Role" NOT NULL,
    "scope" "MembershipScope" NOT NULL DEFAULT 'ALL_BRANCHES',
    "locationIds" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "serviceIds" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "status" "MembershipStatus" NOT NULL DEFAULT 'ACTIVE',
    "invitedBy" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Membership_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "Membership_userId_tenantId_key" ON "Membership"("userId", "tenantId");

-- CreateIndex
CREATE INDEX "Membership_tenantId_status_idx" ON "Membership"("tenantId", "status");

-- CreateIndex
CREATE INDEX "Membership_tenantId_role_idx" ON "Membership"("tenantId", "role");

-- AddForeignKey
ALTER TABLE "Membership" ADD CONSTRAINT "Membership_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Membership" ADD CONSTRAINT "Membership_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Backfill: every existing user becomes a member of their tenant.
-- Owners/admins (and super admins) see all branches. Everyone else keeps the
-- legacy meaning of allowedLocationIds: a non-empty list restricts the person
-- to those branches, an empty list means unrestricted.
INSERT INTO "Membership" ("id", "userId", "tenantId", "role", "scope", "locationIds", "serviceIds", "status", "createdAt", "updatedAt")
SELECT
    gen_random_uuid()::text,
    u."id",
    u."tenantId",
    u."role",
    CASE
        WHEN u."role" IN ('OWNER', 'ADMIN', 'SUPER_ADMIN') THEN 'ALL_BRANCHES'::"MembershipScope"
        WHEN COALESCE(array_length(u."allowedLocationIds", 1), 0) = 0 THEN 'ALL_BRANCHES'::"MembershipScope"
        ELSE 'SELECTED'::"MembershipScope"
    END,
    CASE
        WHEN u."role" IN ('OWNER', 'ADMIN', 'SUPER_ADMIN') THEN ARRAY[]::TEXT[]
        ELSE COALESCE(u."allowedLocationIds", ARRAY[]::TEXT[])
    END,
    COALESCE(u."allowedServiceIds", ARRAY[]::TEXT[]),
    'ACTIVE'::"MembershipStatus",
    CURRENT_TIMESTAMP,
    CURRENT_TIMESTAMP
FROM "User" u
ON CONFLICT ("userId", "tenantId") DO NOTHING;
