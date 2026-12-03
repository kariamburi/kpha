BEGIN;
ALTER TABLE "MembershipCategory" ADD COLUMN "registrationFee" DOUBLE PRECISION NOT NULL DEFAULT 0;
ALTER TABLE "MembershipApplication" ADD COLUMN "quotedRegistrationFee" DOUBLE PRECISION, ADD COLUMN "quotedAnnualFee" DOUBLE PRECISION;
-- Preserve the old annual-only pricing for existing checkouts and paid applications.
UPDATE "MembershipApplication" a SET "quotedRegistrationFee" = 0,
    "quotedAnnualFee" = CASE WHEN a."paymentReference" LIKE 'FREE-%' THEN 0 ELSE c."annualFee" END
FROM "MembershipCategory" c WHERE a."categoryId" = c.id
AND (a."paymentReference" IS NOT NULL OR a."paymentStatus" = 'PAID');
COMMIT;
