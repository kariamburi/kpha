ALTER TABLE "MembershipApplication" ADD COLUMN "archivedAt" TIMESTAMP(3), ADD COLUMN "archivedBy" TEXT;
ALTER TABLE "Member" ADD COLUMN "archivedAt" TIMESTAMP(3), ADD COLUMN "archivedBy" TEXT;
CREATE INDEX "MembershipApplication_archivedAt_idx" ON "MembershipApplication"("archivedAt");
CREATE INDEX "Member_archivedAt_idx" ON "Member"("archivedAt");
