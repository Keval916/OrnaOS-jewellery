-- Add exclusive platform SUPERADMIN role to UserRole enum
ALTER TYPE "UserRole" ADD VALUE IF NOT EXISTS 'SUPERADMIN';
