-- Add configurable PDF invoice template column on Company
ALTER TABLE "Company"
  ADD COLUMN IF NOT EXISTS "pdfTemplate" TEXT NOT NULL DEFAULT 'ROYAL_GOLD';
