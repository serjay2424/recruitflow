BEGIN;
CREATE TABLE "Recruiter" (
  "id" UUID PRIMARY KEY,
  "email" VARCHAR(254) NOT NULL,
  "name" VARCHAR(80) NOT NULL,
  "passwordHash" TEXT NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE UNIQUE INDEX "Recruiter_email_key" ON "Recruiter"("email");
CREATE TABLE "Session" (
  "id" UUID PRIMARY KEY,
  "recruiterId" UUID NOT NULL REFERENCES "Recruiter"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  "expiresAt" TIMESTAMP(3) NOT NULL
);
CREATE INDEX "Session_recruiterId_idx" ON "Session"("recruiterId");
CREATE INDEX "Session_expiresAt_idx" ON "Session"("expiresAt");
COMMIT;
