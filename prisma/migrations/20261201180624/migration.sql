/*
  Warnings:

  - You are about to drop the column `source` on the `Company` table. All the data in the column will be lost.
  - You are about to drop the column `jobTypes` on the `Job` table. All the data in the column will be lost.
  - You are about to drop the column `subCompanyId` on the `Job` table. All the data in the column will be lost.
  - You are about to drop the `SubCompany` table. If the table is not empty, all the data it contains will be lost.
  - Made the column `companyId` on table `Job` required. This step will fail if there are existing NULL values in that column.

*/
-- DropForeignKey
ALTER TABLE "Job" DROP CONSTRAINT "Job_companyId_fkey";

-- DropForeignKey
ALTER TABLE "Job" DROP CONSTRAINT "Job_subCompanyId_fkey";

-- DropForeignKey
ALTER TABLE "SubCompany" DROP CONSTRAINT "SubCompany_parentCompanyId_fkey";

-- AlterTable
ALTER TABLE "Company" DROP COLUMN "source";

-- AlterTable
ALTER TABLE "Job" DROP COLUMN "jobTypes",
DROP COLUMN "subCompanyId",
ALTER COLUMN "companyId" SET NOT NULL;

-- DropTable
DROP TABLE "SubCompany";

-- AddForeignKey
ALTER TABLE "Job" ADD CONSTRAINT "Job_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "Company"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
