-- Add customizable PDF designer config JSON column on Company
ALTER TABLE "Company"
  ADD COLUMN IF NOT EXISTS "pdfConfig" JSONB;
