-- Keep all existing job and trade-specific fields untouched.
-- The empty array default makes existing jobs migrate without losing data.
ALTER TABLE "Job"
ADD COLUMN IF NOT EXISTS "jobTypes" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[];
