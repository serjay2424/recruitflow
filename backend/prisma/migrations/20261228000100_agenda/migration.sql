-- CreateTable
CREATE TABLE "AgendaEntry" (
    "recruiterId" UUID NOT NULL,
    "id" UUID NOT NULL,
    "kind" TEXT NOT NULL,
    "title" VARCHAR(120) NOT NULL,
    "date" VARCHAR(10) NOT NULL,
    "time" VARCHAR(5) NOT NULL,
    "done" BOOLEAN NOT NULL DEFAULT false,
    "email" TEXT,

    CONSTRAINT "AgendaEntry_pkey" PRIMARY KEY ("recruiterId","id")
);

-- CreateIndex
CREATE INDEX "AgendaEntry_recruiterId_email_idx" ON "AgendaEntry"("recruiterId", "email");

-- AddForeignKey
ALTER TABLE "AgendaEntry" ADD CONSTRAINT "AgendaEntry_recruiterId_fkey" FOREIGN KEY ("recruiterId") REFERENCES "Recruiter"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AgendaEntry" ADD CONSTRAINT "AgendaEntry_recruiterId_email_fkey" FOREIGN KEY ("recruiterId", "email") REFERENCES "Candidate"("recruiterId", "email") ON DELETE NO ACTION ON UPDATE CASCADE;

-- A completed interview no longer reserves the recruiter's slot.
CREATE UNIQUE INDEX "AgendaEntry_open_slot" ON "AgendaEntry" ("recruiterId", "date", "time")
WHERE "kind" = 'Interview' AND NOT "done";
