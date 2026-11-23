CREATE TYPE "ApplicationReviewStatus" AS ENUM ('DRAFT', 'SUBMITTED', 'APPROVED', 'REJECTED');
ALTER TABLE "MembershipApplication" ADD COLUMN "reviewStatus" "ApplicationReviewStatus" NOT NULL DEFAULT 'DRAFT', ADD COLUMN "submittedAt" TIMESTAMP(3), ADD COLUMN "reviewedAt" TIMESTAMP(3), ADD COLUMN "paymentToken" TEXT;
CREATE UNIQUE INDEX "MembershipApplication_paymentToken_key" ON "MembershipApplication"("paymentToken");
-- Existing records remain unchanged; do not reclassify previously paid applications automatically.

-- Preserve historical application state for older completed records.
UPDATE "MembershipApplication" SET "reviewStatus" = 'APPROVED', "reviewedAt" = "updatedAt", "submittedAt" = "createdAt" WHERE "status" = 'APPROVED';
UPDATE "MembershipApplication" SET "reviewStatus" = 'REJECTED', "reviewedAt" = "updatedAt", "submittedAt" = "createdAt" WHERE "status" = 'REJECTED';
UPDATE "MembershipApplication" SET "reviewStatus" = 'SUBMITTED', "submittedAt" = "createdAt" WHERE "status" = 'PENDING' AND "paymentStatus" = 'PAID';
