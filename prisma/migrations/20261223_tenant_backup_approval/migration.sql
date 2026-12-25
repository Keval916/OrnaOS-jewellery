ALTER TABLE "BackupRecord"
  ADD COLUMN IF NOT EXISTS "fileData" BYTEA,
  ADD COLUMN IF NOT EXISTS "accessRequestId" TEXT;

CREATE TABLE IF NOT EXISTS "BackupAccessRequest" (
  "id" TEXT NOT NULL,
  "companyId" TEXT NOT NULL,
  "requestedById" TEXT NOT NULL,
  "reason" TEXT NOT NULL,
  "status" TEXT NOT NULL DEFAULT 'PENDING',
  "reviewedById" TEXT,
  "reviewedAt" TIMESTAMP(3),
  "reviewNote" TEXT,
  "consumedAt" TIMESTAMP(3),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "BackupAccessRequest_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "BackupAccessRequest_companyId_fkey"
    FOREIGN KEY ("companyId") REFERENCES "Company"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "BackupAccessRequest_requestedById_fkey"
    FOREIGN KEY ("requestedById") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "BackupAccessRequest_reviewedById_fkey"
    FOREIGN KEY ("reviewedById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE
);

CREATE INDEX IF NOT EXISTS "BackupAccessRequest_companyId_status_createdAt_idx"
  ON "BackupAccessRequest"("companyId", "status", "createdAt");
CREATE INDEX IF NOT EXISTS "BackupAccessRequest_status_createdAt_idx"
  ON "BackupAccessRequest"("status", "createdAt");

CREATE UNIQUE INDEX IF NOT EXISTS "BackupRecord_accessRequestId_key"
  ON "BackupRecord"("accessRequestId");

DO $$ BEGIN
  ALTER TABLE "BackupRecord"
    ADD CONSTRAINT "BackupRecord_accessRequestId_fkey"
    FOREIGN KEY ("accessRequestId") REFERENCES "BackupAccessRequest"("id") ON DELETE SET NULL ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;
