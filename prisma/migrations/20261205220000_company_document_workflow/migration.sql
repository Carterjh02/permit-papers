-- Additive only. Existing template and job records remain unchanged.
ALTER TABLE "FormTemplate" ADD COLUMN "documentFormat" TEXT NOT NULL DEFAULT 'PDF',
 ADD COLUMN "approvalStatus" TEXT, ADD COLUMN "companyOwnerId" TEXT,
 ADD COLUMN "versionNumber" INTEGER NOT NULL DEFAULT 1, ADD COLUMN "supersedesTemplateId" TEXT,
 ADD COLUMN "approvedAt" TIMESTAMP(3), ADD COLUMN "approvedById" TEXT, ADD COLUMN "excelMappings" JSONB;
ALTER TABLE "JobDocument" ADD COLUMN "generationStatus" TEXT, ADD COLUMN "generationError" TEXT,
 ADD COLUMN "generatedAt" TIMESTAMP(3);
CREATE TABLE "CompanyDocumentRequest" (
 "id" TEXT NOT NULL PRIMARY KEY, "companyId" TEXT NOT NULL,
 "submittedById" TEXT NOT NULL, "submittedByName" TEXT NOT NULL,
 "origin" TEXT NOT NULL DEFAULT 'COMPANY', "name" TEXT NOT NULL,
 "description" TEXT NOT NULL DEFAULT '', "instructions" TEXT NOT NULL DEFAULT '',
 "originalName" TEXT NOT NULL, "sourcePath" TEXT NOT NULL, "documentFormat" TEXT NOT NULL,
 "status" TEXT NOT NULL DEFAULT 'SUBMITTED', "fee" DECIMAL(10,2),
 "paymentStatus" TEXT NOT NULL DEFAULT 'UNPAID', "reviewNote" TEXT NOT NULL DEFAULT '',
 "mappings" JSONB NOT NULL, "testedHash" TEXT, "testPath" TEXT, "revisionOfId" TEXT,
 "approvedTemplateId" TEXT, "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
 "updatedAt" TIMESTAMP(3) NOT NULL,
 CONSTRAINT "CompanyDocumentRequest_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "Company"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
 CONSTRAINT "CompanyDocumentRequest_approvedTemplateId_fkey" FOREIGN KEY ("approvedTemplateId") REFERENCES "FormTemplate"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);
CREATE UNIQUE INDEX "CompanyDocumentRequest_sourcePath_key" ON "CompanyDocumentRequest"("sourcePath");
CREATE UNIQUE INDEX "CompanyDocumentRequest_approvedTemplateId_key" ON "CompanyDocumentRequest"("approvedTemplateId");
CREATE INDEX "CompanyDocumentRequest_companyId_status_idx" ON "CompanyDocumentRequest"("companyId", "status");
CREATE INDEX "CompanyDocumentRequest_status_createdAt_idx" ON "CompanyDocumentRequest"("status", "createdAt");
