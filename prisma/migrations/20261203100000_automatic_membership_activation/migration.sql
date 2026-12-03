ALTER TABLE "MembershipApplication" ADD COLUMN "activatedMemberId" TEXT,
ADD COLUMN "welcomeEmailSentAt" TIMESTAMP(3),
ADD COLUMN "welcomeEmailClaimedAt" TIMESTAMP(3);
