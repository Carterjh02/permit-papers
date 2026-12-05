-- DropForeignKey
ALTER TABLE "Job" DROP CONSTRAINT "Job_companyId_fkey";

-- AlterTable
ALTER TABLE "Company" ADD COLUMN     "source" TEXT DEFAULT 'insourced';

-- AlterTable
ALTER TABLE "Job" ADD COLUMN     "subCompanyId" TEXT,
ALTER COLUMN "companyId" DROP NOT NULL;

-- CreateTable
CREATE TABLE "SubCompany" (
    "id" TEXT NOT NULL,
    "parentCompanyId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "companyCode" TEXT,
    "email" TEXT,
    "phone" TEXT,
    "address" TEXT,
    "website" TEXT,
    "logoUrl" TEXT,
    "addressCity" TEXT,
    "addressState" TEXT,
    "addressStreet" TEXT,
    "addressZip" TEXT,
    "descOfImprov" TEXT,
    "qualifierName" TEXT,
    "licenseNumber" TEXT,
    "roofingLicenseNumber" TEXT,
    "roofingQualifierName" TEXT,
    "roofingDescOfImprov" TEXT,
    "mechanicalLicenseNumber" TEXT,
    "mechanicalQualifierName" TEXT,
    "mechanicalDescOfImprov" TEXT,
    "electricLicenseNumber" TEXT,
    "electricQualifierName" TEXT,
    "electricDescOfImprov" TEXT,
    "companyContactName" TEXT,
    "companyContactPhone" TEXT,
    "companyContactEmail" TEXT,

    CONSTRAINT "SubCompany_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "SubCompany_companyCode_key" ON "SubCompany"("companyCode");

-- AddForeignKey
ALTER TABLE "SubCompany" ADD CONSTRAINT "SubCompany_parentCompanyId_fkey" FOREIGN KEY ("parentCompanyId") REFERENCES "Company"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Job" ADD CONSTRAINT "Job_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "Company"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Job" ADD CONSTRAINT "Job_subCompanyId_fkey" FOREIGN KEY ("subCompanyId") REFERENCES "SubCompany"("id") ON DELETE SET NULL ON UPDATE CASCADE;
