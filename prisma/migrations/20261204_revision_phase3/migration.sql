-- Revision phase 3 (2026-12-04): keyword repository. Additive only: one new table, no existing data changed.
CREATE TABLE IF NOT EXISTS "RuleTerm" (
    "id" TEXT NOT NULL,
    "ruleId" TEXT NOT NULL,
    "ruleType" TEXT NOT NULL,
    "value" TEXT NOT NULL,
    "term" TEXT NOT NULL,
    "termType" TEXT NOT NULL,
    "language" TEXT NOT NULL DEFAULT 'UNSPECIFIED',
    "languageBasis" TEXT,
    "provenance" TEXT NOT NULL DEFAULT 'NOT_RECORDED',
    "citation" TEXT,
    "notes" TEXT,
    "inRule" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "RuleTerm_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX IF NOT EXISTS "RuleTerm_ruleId_termType_term_key" ON "RuleTerm"("ruleId", "termType", "term");
CREATE INDEX IF NOT EXISTS "RuleTerm_ruleType_value_idx" ON "RuleTerm"("ruleType", "value");
