-- Email-authenticated one-time recovery for incomplete membership applications.
ALTER TABLE "MembershipApplication" ADD COLUMN "resumeTokenHash" TEXT, ADD COLUMN "resumeTokenExpiresAt" TIMESTAMP(3), ADD COLUMN "resumeRequestedAt" TIMESTAMP(3);
CREATE UNIQUE INDEX "MembershipApplication_resumeTokenHash_key" ON "MembershipApplication"("resumeTokenHash");
