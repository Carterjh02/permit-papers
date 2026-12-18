-- Additive; existing company and job identifiers are preserved.
ALTER TABLE "User" ADD COLUMN "authVersion" INTEGER NOT NULL DEFAULT 0;
ALTER TABLE "User" ADD COLUMN "policyVersion" TEXT;
ALTER TABLE "Company" ADD COLUMN "nextJobNumber" INTEGER NOT NULL DEFAULT 1;
UPDATE "Company" AS c SET "nextJobNumber" = COALESCE((SELECT MAX(j."jobNumber") + 1 FROM "Job" j WHERE j."companyId" = c."id"), 1);
CREATE TABLE "PolicyAcceptance" (
  "id" TEXT NOT NULL, "userId" TEXT NOT NULL, "companyId" TEXT, "version" TEXT NOT NULL,
  "acceptedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "PolicyAcceptance_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "PolicyAcceptance_userId_version_key" ON "PolicyAcceptance"("userId", "version");
CREATE TABLE "PrivacyRequest" (
  "id" TEXT NOT NULL, "userId" TEXT NOT NULL, "companyId" TEXT, "type" TEXT NOT NULL,
  "status" TEXT NOT NULL DEFAULT 'RECEIVED', "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL, "reviewedById" TEXT, "reviewedAt" TIMESTAMP(3),
  CONSTRAINT "PrivacyRequest_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "PrivacyRequest_companyId_createdAt_idx" ON "PrivacyRequest"("companyId", "createdAt");
CREATE INDEX "PrivacyRequest_status_createdAt_idx" ON "PrivacyRequest"("status", "createdAt");
CREATE TABLE "SecurityThrottle" (
  "key" TEXT NOT NULL, "count" INTEGER NOT NULL, "expiresAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "SecurityThrottle_pkey" PRIMARY KEY ("key")
);
CREATE INDEX "SecurityThrottle_expiresAt_idx" ON "SecurityThrottle"("expiresAt");
-- Do not expose new internal tables through Supabase's public API.
-- Prisma uses a privileged server-side connection; do not install permissive policies.
ALTER TABLE "PolicyAcceptance" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "PrivacyRequest" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "SecurityThrottle" ENABLE ROW LEVEL SECURITY;

ALTER TABLE "CompanyDocumentRequest" ADD COLUMN "quoteAcceptedFee" DECIMAL(10,2), ADD COLUMN "quoteAcceptedAt" TIMESTAMP(3), ADD COLUMN "quoteAcceptedById" TEXT;
