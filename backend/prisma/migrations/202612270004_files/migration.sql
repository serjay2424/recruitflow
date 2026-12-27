CREATE TABLE "CandidateFile" (
  "candidateId" UUID NOT NULL REFERENCES "Candidate"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  "kind" TEXT NOT NULL,
  "extension" TEXT NOT NULL,
  "bytes" BYTEA NOT NULL,
  PRIMARY KEY ("candidateId", "kind"),
  CHECK (("kind" = 'resume' AND "extension" IN ('pdf','docx') AND octet_length("bytes") BETWEEN 1 AND 5242880)
      OR ("kind" = 'photo' AND "extension" IN ('png','jpg') AND octet_length("bytes") BETWEEN 1 AND 2097152))
);
