-- Superadmin-granted menu access for each company (no licence key required)
ALTER TABLE "Company" ADD COLUMN IF NOT EXISTS "manualModules" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[];
ALTER TABLE "Company" ADD COLUMN IF NOT EXISTS "manualAiFeatures" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[];
