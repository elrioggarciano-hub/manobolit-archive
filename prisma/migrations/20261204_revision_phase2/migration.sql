-- Final-defense revision, Phase 2. ADDITIVE ONLY: new tables and new columns; nothing is dropped or renamed.
-- Safe for the currently deployed app (it does not select the new columns or tables).

-- 1. Lexicon provenance / verification -------------------------------------------------------------
-- Existing rows are marked BASELINE (they predate the revision); rows added later default to APPROVED.
ALTER TABLE "LexiconEntry" ADD COLUMN IF NOT EXISTS "verificationStatus" TEXT NOT NULL DEFAULT 'BASELINE';
ALTER TABLE "LexiconEntry" ALTER COLUMN "verificationStatus" SET DEFAULT 'APPROVED';
ALTER TABLE "LexiconEntry" ADD COLUMN IF NOT EXISTS "collection" TEXT;
ALTER TABLE "LexiconEntry" ADD COLUMN IF NOT EXISTS "dialect" TEXT;
ALTER TABLE "LexiconEntry" ADD COLUMN IF NOT EXISTS "exampleSentence" TEXT;
ALTER TABLE "LexiconEntry" ADD COLUMN IF NOT EXISTS "reviewedBy" TEXT;
ALTER TABLE "LexiconEntry" ADD COLUMN IF NOT EXISTS "reviewedAt" TIMESTAMP(3);
CREATE INDEX IF NOT EXISTS "LexiconEntry_verificationStatus_idx" ON "LexiconEntry"("verificationStatus");

-- Tag the original 266-row baseline (158 SIL Webonary + 108 archive words) so it stays identifiable.
-- Restricted to rows created before this revision so re-running never tags later additions.
UPDATE "LexiconEntry"
   SET "collection" = 'BASELINE_266'
 WHERE "collection" IS NULL
   AND "kind" IN ('WORD', 'WEBONARY')
   AND "createdAt" < TIMESTAMP '2026-12-04 00:00:00';

-- 2. Pending vocabulary queue --------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS "PendingVocabulary" (
  "id"                 TEXT NOT NULL,
  "word"               TEXT NOT NULL,
  "normalized"         TEXT NOT NULL,
  "occurrences"        INTEGER NOT NULL DEFAULT 1,
  "contexts"           TEXT NOT NULL DEFAULT '[]',
  "bibleAttested"      BOOLEAN NOT NULL DEFAULT false,
  "possibleDuplicates" TEXT NOT NULL DEFAULT '[]',
  "status"             TEXT NOT NULL DEFAULT 'PENDING',
  "proposedEnglish"    TEXT,
  "proposedBisaya"     TEXT,
  "proposedDefinition" TEXT,
  "proposedPos"        TEXT,
  "proposedDialect"    TEXT,
  "reviewedBy"         TEXT,
  "reviewedAt"         TIMESTAMP(3),
  "reviewNotes"        TEXT,
  "approvedLexiconId"  TEXT,
  "createdAt"          TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt"          TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "PendingVocabulary_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX IF NOT EXISTS "PendingVocabulary_normalized_key" ON "PendingVocabulary"("normalized");
CREATE INDEX IF NOT EXISTS "PendingVocabulary_status_idx" ON "PendingVocabulary"("status");

-- 3. Audit log -----------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS "AuditLog" (
  "id"         TEXT NOT NULL,
  "action"     TEXT NOT NULL,
  "entityType" TEXT NOT NULL,
  "entityId"   TEXT,
  "actor"      TEXT NOT NULL DEFAULT 'admin',
  "summary"    TEXT NOT NULL,
  "before"     TEXT,
  "after"      TEXT,
  "createdAt"  TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "AuditLog_pkey" PRIMARY KEY ("id")
);
CREATE INDEX IF NOT EXISTS "AuditLog_entityType_entityId_idx" ON "AuditLog"("entityType", "entityId");
CREATE INDEX IF NOT EXISTS "AuditLog_createdAt_idx" ON "AuditLog"("createdAt");

-- 4. Dataset versions and evaluation history ------------------------------------------------------
CREATE TABLE IF NOT EXISTS "DatasetVersion" (
  "id"          TEXT NOT NULL,
  "fingerprint" TEXT NOT NULL,
  "task"        TEXT NOT NULL,
  "description" TEXT NOT NULL,
  "size"        INTEGER NOT NULL,
  "labelCounts" TEXT NOT NULL,
  "records"     TEXT NOT NULL,
  "createdAt"   TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "DatasetVersion_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX IF NOT EXISTS "DatasetVersion_fingerprint_key" ON "DatasetVersion"("fingerprint");

CREATE TABLE IF NOT EXISTS "EvaluationRun" (
  "id"               TEXT NOT NULL,
  "task"             TEXT NOT NULL,
  "protocol"         TEXT NOT NULL,
  "datasetVersionId" TEXT,
  "modelVersion"     TEXT,
  "trainSize"        INTEGER NOT NULL,
  "testSize"         INTEGER NOT NULL,
  "config"           TEXT NOT NULL,
  "notes"            TEXT,
  "triggeredBy"      TEXT NOT NULL DEFAULT 'system',
  "durationMs"       INTEGER,
  "createdAt"        TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "EvaluationRun_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "EvaluationRun_datasetVersionId_fkey" FOREIGN KEY ("datasetVersionId")
    REFERENCES "DatasetVersion"("id") ON DELETE SET NULL ON UPDATE CASCADE
);
CREATE INDEX IF NOT EXISTS "EvaluationRun_task_createdAt_idx" ON "EvaluationRun"("task", "createdAt");

CREATE TABLE IF NOT EXISTS "EvaluationResult" (
  "id"                 TEXT NOT NULL,
  "runId"              TEXT NOT NULL,
  "system"             TEXT NOT NULL,
  "accuracy"           DOUBLE PRECISION NOT NULL,
  "macroPrecision"     DOUBLE PRECISION NOT NULL,
  "macroRecall"        DOUBLE PRECISION NOT NULL,
  "macroF1"            DOUBLE PRECISION NOT NULL,
  "weightedPrecision"  DOUBLE PRECISION,
  "weightedRecall"     DOUBLE PRECISION,
  "weightedF1"         DOUBLE PRECISION,
  "microF1"            DOUBLE PRECISION,
  "coverage"           DOUBLE PRECISION,
  "accuracyOnAnswered" DOUBLE PRECISION,
  "labels"             TEXT NOT NULL,
  "confusionMatrix"    TEXT NOT NULL,
  "perClass"           TEXT NOT NULL,
  "predictions"        TEXT,
  CONSTRAINT "EvaluationResult_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "EvaluationResult_runId_fkey" FOREIGN KEY ("runId")
    REFERENCES "EvaluationRun"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE INDEX IF NOT EXISTS "EvaluationResult_runId_idx" ON "EvaluationResult"("runId");

-- 5. Housekeeping: a training job left RUNNING by a timed-out serverless call is marked FAILED.
UPDATE "MLTrainingJob"
   SET "status" = 'FAILED',
       "errorMessage" = COALESCE("errorMessage", 'Marked FAILED by migration 20261204: still RUNNING more than 1 hour after start (serverless timeout)'),
       "completedAt" = COALESCE("completedAt", CURRENT_TIMESTAMP)
 WHERE "status" = 'RUNNING'
   AND "startedAt" < CURRENT_TIMESTAMP - INTERVAL '1 hour';
