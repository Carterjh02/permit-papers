-- ============================================================
-- PERMITPAPERS.COM
-- Dashboard Job Metadata Expansion
-- ============================================================
--
-- PURPOSE:
--
-- 1. Add optional CRM / Prospect Number
-- 2. Change default Job Status to "new"
-- 3. Add optional user dashboard column preferences
-- 4. Add indexes for dashboard lookups
--
-- All new columns are nullable.
-- No existing data is removed.
-- No unique constraints are introduced.
-- ============================================================


-- ============================================================
-- 1. ADD OPTIONAL CRM NUMBER
-- ============================================================

ALTER TABLE "Job"
ADD COLUMN "crmNumber" TEXT;


-- ============================================================
-- 2. UPDATE DEFAULT JOB STATUS
-- ============================================================
--
-- Changes the default for newly created jobs.
--
-- Existing values are preserved:
--   "open"
--   "closed"
--   NULL
--   or any other existing value
--
-- ============================================================

ALTER TABLE "Job"
ALTER COLUMN "status" SET DEFAULT 'new';


-- ============================================================
-- 3. ADD DASHBOARD COLUMN PREFERENCES
-- ============================================================
--
-- Optional JSON storage for individual user preferences.
--
-- Existing users receive NULL.
--
-- ============================================================

ALTER TABLE "UserPreferences"
ADD COLUMN "jobTableColumns" JSONB;


-- ============================================================
-- 4. ADD NON-UNIQUE DASHBOARD INDEXES
-- ============================================================

CREATE INDEX "Job_companyId_jobNumber_idx"
ON "Job"("companyId", "jobNumber");


CREATE INDEX "Job_companyId_crmNumber_idx"
ON "Job"("companyId", "crmNumber");


CREATE INDEX "Job_companyId_status_createdAt_idx"
ON "Job"("companyId", "status", "createdAt");