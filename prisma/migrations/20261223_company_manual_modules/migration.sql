-- Superadmin-granted menu access, used when a company has no signed licence key
ALTER TABLE "Company" ADD COLUMN "manualModules" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[];
ALTER TABLE "Company" ADD COLUMN "manualAiFeatures" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[];
