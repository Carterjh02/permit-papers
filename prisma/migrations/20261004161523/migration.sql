/*
  Warnings:

  - A unique constraint covering the columns `[parentCompanyCode]` on the table `SubCompany` will be added. If there are existing duplicate values, this will fail.

*/
-- AlterTable
ALTER TABLE "SubCompany" ADD COLUMN     "businessTaxReceipt" TEXT,
ADD COLUMN     "parentCompanyCode" TEXT;

-- CreateIndex
CREATE UNIQUE INDEX "SubCompany_parentCompanyCode_key" ON "SubCompany"("parentCompanyCode");
