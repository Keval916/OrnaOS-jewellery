-- Add OTP verification fields for Owner self-service password change
ALTER TABLE "User"
  ADD COLUMN IF NOT EXISTS "passwordOtpHash" TEXT,
  ADD COLUMN IF NOT EXISTS "passwordOtpExpiresAt" TIMESTAMP(3);
