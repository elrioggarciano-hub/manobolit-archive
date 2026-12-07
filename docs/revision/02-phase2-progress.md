# Phase 2 progress: foundations that do not depend on open decisions

Date: 2026-12-04. Scope: items that could start before the answers to questions Q1–Q7 in the Phase 1 audit ([01-phase1-audit.md](01-phase1-audit.md)). All schema changes are additive (migration `20261204_revision_phase2`). No existing records were deleted. Nothing has been committed to git.

Status key:
- **Verified**: tested, with evidence linked.
- **Implemented, not yet exercised**: the code compiles, but no live run has happened yet.
- **Not started**

## 1. Status

| # | Item | Status | Evidence |
|---|------|--------|----------|
| 1 | Migration: lexicon verification fields, pending-vocabulary queue, audit log, dataset versions, evaluation runs/results | Verified (applied to the live DB) | `evidence/phase2-migration-verification.txt`; backups in `backups/` |
| 2 | Translation pipeline: phrases first (longest match, no overlap), then words, then affix + root; each word counted once; learned suggestions shown but not counted | Verified | `evidence/phase2/translation-pipeline-tests.txt` (7 tests; the old code over-counted on 5 of 24 inputs) |
| 3 | Coverage and quality on the Translator page: words translated / total, quality level, the untranslated words, caveat that coverage ≠ accuracy | Verified (headless browser) | `evidence/phase2/ui-checks.txt` U6, `ui-translator-coverage.png` |
| 4 | Automatic vocabulary extraction into a **pending** queue. Nothing enters the lexicon without approval | Verified | `evidence/phase2/vocabulary-tests.txt` V1–V6, `vocabulary-scan.txt` |
| 5 | Duplicate / variant hints (o/u spelling, affix + listed word, similar spelling), shown to the reviewer and never auto-merged | Verified | tests D1–D5; 116 of 406 queue rows carry hints |
| 6 | Re-scans do not double-count | Verified (unit and live DB) | tests M1–M3. Live: first scan created 406 rows and the re-scan updated the same 406 with identical counts (e.g. *nu* = 42 both times) |
| 7 | Admin approval: requires an English or Bisaya translation, or a definition; blocks a spelling already in the lexicon unless marked as a different meaning; records reviewer and date | Validation paths verified; **the full approve/reject was not run**, because that would put a meaning into the live lexicon without a real source | `evidence/phase2/api-checks.txt` A8–A10 |
| 8 | Lexicon dashboard: distinct forms, baseline 266, reviewed additions, queue counts, rows by source, latest additions with reviewer | Verified | API A7/A13; UI U1; `ui-vocabulary-review.png` |
| 9 | Vocabulary Review admin tab: filters, search, sort, pagination, review panel with contexts and hints | Verified (headless browser, read-only) | UI U1–U3 |
| 10 | Audit log on all admin write routes; Audit Log admin tab with filters and before/after | Verified for SCAN events (4 recorded). Other actions are wired but appear only when an admin makes that change | API A14–A15; UI U4–U5; `ui-audit-log.png` |
| 11 | Entry save no longer silently auto-fills Manobo title, transcription or translations | Implemented. No entry was edited during testing, to protect the research data | code: `app/api/entries/route.ts`, `[id]/route.ts` |
| 12 | Dead `/api/admin/storage` call removed from the entry form | Done (no other references) | — |
| 13 | Stuck training jobs closed (more than 15 min RUNNING → FAILED) | Migration closed existing ones (verified). The automatic check in the trainer is implemented, not yet exercised | migration verification |
| 14 | Evaluation-run history: every retrain saves LOOCV metrics for MAJORITY / ML_ONLY / RULES_FRAMEWORK / HYBRID, marked "development estimate, not independent" | Implemented, not yet exercised (needs a retrain) | — |
| 15 | Evaluation dashboard, held-out test, strict-rules baseline, weight and threshold selection | Not started (Phase 3; depends on Q3) | — |

API protection checked: GETs and PATCH on the vocabulary and audit routes return 401 without the admin cookie (A1–A3).

## 2. Defects found and fixed during this phase

1. **Archive words treated as unknown.** The extractor only recognised SIL Webonary entries. The 108 archive WORD entries, and any word approved later, would have kept returning to the queue. Fixed and covered by test V2.
2. **Bible check always on.** `scanEntries` ignored its `withBible` option, so saving one entry would have loaded the large Bible index. Fixed.
3. **Scan transaction timed out.** Writes ran as 100-statement transactions and exceeded Prisma's 5-second limit, so the first scan rolled back completely and wrote nothing. Now: one multi-row insert for new words, and updates in small independent groups.
4. **No duplicate hints at all.** A filter dropped every lexicon form when the candidate was new. Fixed. The first run's output is kept for transparency in `vocabulary-scan-run1-before-dupe-fix.txt`.
5. **Corpus badges always showed 0.** "Archive Lexicon (0 words) / SIL Webonary (0 supplemented)" on the Translator was never filled by the database path; this predates the revision. Fixed (UI U6 now shows 1).
6. **Misleading pager.** The queue and audit pagers showed "0 words" while loading. They now say "Loading…".
7. **Hidden script errors.** Evaluation scripts transpiled Prisma's generated JavaScript (`allowJs`), which replaced real database errors with "Must call super constructor". `scripts/evaluation/tsconfig.json` now sets `allowJs: false`.

## 3. What the scan shows (measured, 22 entries)

From `evidence/phase2/vocabulary-scan.txt`:

| Measure | Count |
|---|---|
| Word tokens in titles + transcriptions | 1,297 |
| Tokens already covered by the lexicon | 524 (40.4%) |
| Distinct forms not in the lexicon (queued as PENDING) | 406 |
| Queued forms that also occur in the Agusan Manobo New Testament | 110 |
| Queued forms with possible-duplicate hints | 116 |

Important for the 1,000-word target:

- The queue is **not** 406 new Manobo words. It includes:
  - function words and particles (*nu, no, ko, na, din*)
  - spelling variants of each other (*nu / no, su / so, iyo / iyu*)
  - personal names (*Juan*)
  - Bisaya and Spanish loans in the transcriptions (*pero, gusto, trabaho, tapos*)
  - the affix *pig* written as a separate word

  Each needs a reviewer's decision.
- The lexicon has **198 distinct forms** (266 rows). Even if every queued word were approved, the total would be about 600. Reaching ~1,000 therefore needs another verified source (question **Q4**: dictionary licence / Bible alignment / field list). It cannot come from the 22 archive texts alone.
- No meanings were entered for any queued word. Supplying them requires a source (a native speaker, a dictionary page) that I do not have.

## 4. How to reproduce

```
npm run test:translation        # 7 pipeline tests
npm run test:vocabulary         # 14 extraction / duplicate / merge tests
npm run scan:vocabulary         # scan all entries into the queue (writes PENDING rows only)
npx tsc --noEmit -p tsconfig.json
```

The API and UI checks were run against `next dev` on port 3100 with a locally minted admin cookie; their transcripts are in `evidence/phase2/`.

## 5. Still waiting on decisions (unchanged from Phase 1)

- **Q1** Bisaya and Cebuano: one language or two?
- **Q2** Which manuscript file is authoritative?
- **Q3** Held-out, expert-labelled test pieces.
- **Q4** Lexicon sources and licences.
- **Q5** Subgenre literature.
- **Q6** Test MMS speech recognition?
- **Q7** Song locations, and the source of "0.79".

Phase 3 (classification: strict baseline, nested CV for weight and threshold, score card, keyword repository) can start on the existing data, but its independent-test results need Q3.
