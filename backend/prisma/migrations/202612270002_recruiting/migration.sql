BEGIN;
ALTER TABLE "Recruiter" ADD COLUMN "revision" INTEGER NOT NULL DEFAULT 0;
CREATE TABLE "Job" (
  "recruiterId" UUID NOT NULL REFERENCES "Recruiter"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  "key" TEXT NOT NULL, "title" TEXT NOT NULL, "location" TEXT NOT NULL, "open" BOOLEAN NOT NULL,
  PRIMARY KEY ("recruiterId", "key")
);
CREATE TABLE "Candidate" (
  "id" UUID PRIMARY KEY, "recruiterId" UUID NOT NULL, "jobKey" TEXT NOT NULL,
  "name" TEXT NOT NULL, "email" TEXT NOT NULL, "stage" TEXT NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY ("recruiterId", "jobKey") REFERENCES "Job"("recruiterId", "key") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE UNIQUE INDEX "Candidate_recruiterId_email_key" ON "Candidate"("recruiterId", "email");
CREATE INDEX "Candidate_recruiterId_jobKey_idx" ON "Candidate"("recruiterId", "jobKey");
CREATE TABLE "CandidateEvent" (
  "id" UUID PRIMARY KEY, "candidateId" UUID NOT NULL REFERENCES "Candidate"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP, "stage" TEXT, "note" TEXT
);
CREATE INDEX "CandidateEvent_candidateId_createdAt_idx" ON "CandidateEvent"("candidateId", "createdAt");
COMMIT;
