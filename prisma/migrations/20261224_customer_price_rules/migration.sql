-- Per-customer price rules (showroom/workshop price list, making, wastage, rate and GST overrides)
ALTER TABLE "Customer"
  ADD COLUMN IF NOT EXISTS "priceList" VARCHAR(16),
  ADD COLUMN IF NOT EXISTS "makingDiscountPct" DECIMAL(7,4),
  ADD COLUMN IF NOT EXISTS "makingOverrideType" VARCHAR(16),
  ADD COLUMN IF NOT EXISTS "makingOverrideVal" DECIMAL(14,4),
  ADD COLUMN IF NOT EXISTS "wastageOverridePct" DECIMAL(7,4),
  ADD COLUMN IF NOT EXISTS "rateAdjustmentPerGram" DECIMAL(14,2),
  ADD COLUMN IF NOT EXISTS "gstOverridePct" DECIMAL(7,4);
