# Fixes from the minutes check (2026-12-06)

These are the two items in [minutes-check.md](minutes-check.md) §4 that could be fixed without new data or decisions. No numbers were changed: only their labels and the way the saved classification is computed and shown. Evidence is in [evidence/minutes-fixes/](evidence/minutes-fixes/).

## 1. Dashboard labels (minutes item 16; summary point "source of the 7,355-word vocabulary")

| Before | After |
|---|---|
| "System Accuracy" | "Accuracy on the Archive Entries" |
| Gauge "Out-of-sample LOOCV" | "IN-SAMPLE · LOOCV, N=22" |
| "Vocabulary Size: 7,355" | "Model features (not words): 7,355", with a tooltip saying these are character and word n-gram features |
| Caption claiming an out-of-sample result | Caption: leave-one-out on the 22 entries, computed when the model was trained. **Not an independent test**: the rule keywords, the rule weight and the threshold were set using these same entries, so the figures are optimistic |
| (none) | "Stricter estimate" read from the latest saved run with rule terms of the held-out entry removed (run `yk8g8u4l`, 2026-12-04): rules + ML 59.1%, rules alone 50.0%, ML alone 72.7%. "Still the same 22 entries; no independent test set exists yet" |

Files: `app/dashboard/page.tsx` (reads the saved evaluation run; cache key v11), `app/dashboard/DashboardClient.tsx`.

## 2. One decision path (minutes items 2 and 13)

**Before.** The classification saved when an entry was created or edited came from a second code path (`predictWithML` → `blendRulesWithModel`). It had no rule/ML split, skipped the 3-word minimum, used different input text, and the Review Queue showed it as one number labelled "Model Confidence". When no classification was saved, the Review Queue API filled in placeholders: confidence 0.85, model "v1.0.0-ml", source "TS_HYBRID_ENSEMBLE".

**After.**
- `lib/classification/decide.ts` (new) is the single genre decision: the rule score, the ML score, `final = 0.5·rule + 0.5·ML`, the threshold 0.35 and the 3-word minimum. Both `POST /api/classify` (the Classification page) and the saved classification (`POST/PUT /api/entries` → `predictWithML`) call it with the same input.
- The full score card is stored with each new classification, in the new column `Classification.scoreCard`. The migration `prisma/migrations/20261206_revision_phase7/migration.sql` is additive (`ADD COLUMN IF NOT EXISTS`, nullable). The 44 existing classification rows are untouched.
- Review Queue (`components/admin/SavedScoreCard.tsx`):
  - shows the suggestion, final score, source and model version;
  - shows the rule, ML and final score for the top 4 genres, plus the abstention reason or "Answered";
  - for rows saved before this change it says that their rule and ML scores were not stored;
  - for entries with no saved classification it says so, with no placeholder numbers.
- Review guard (`app/api/review/route.ts`): "Unclassified" (an abstention) can no longer be confirmed or entered as a verified genre. Before this fix, confirming an abstained suggestion would have stored `verifiedGenre = UNCLASSIFIED` and added it to the training data. The request is refused with HTTP 409 before anything is written, and the Confirm button is disabled in that case.
- Entry page (`components/EntryDetail.tsx`): "CONFIDENCE LEVEL" became "FINAL SCORE", with the formula, the two component scores when stored, and "The final score is a blend of the two, not a probability of being correct."

## Verification (executed)

| Test | Result | Evidence |
|---|---|---|
| C12: the classification saved at upload, computed for each of the 22 verified entries, equals the Classification page response (every score row, decision, abstention, themes) | PASS, 22/22 | `test-api.txt` |
| C1–C11: Classification API unchanged against the real model and rules | PASS | `test-api.txt` |
| R8: `CORRECTED` to "Unclassified" is refused (HTTP 409); entry and review count unchanged | PASS | `test-api.txt` |
| R9: Review Queue API returns the stored values with no placeholders (22 entries, 22 with a saved classification, 0 with a score card yet: all were saved before this change) | PASS | `test-api.txt` |
| DB14: a classification with its score card is saved and read back unchanged (inside a rolled-back transaction) | PASS | `test-database.txt` |
| Full suites | test:api 43 passed, 2 need improvement (A12, T6; unchanged), 0 failed. test:database 14/14. Row counts unchanged in both | `test-api.txt`, `test-database.txt` |
| Dashboard in the browser: new heading, "IN-SAMPLE", "Model features (not words)", "Not an independent test", strict estimate 59.1 / 50.0 / 72.7; old labels gone. The first capture showed the longer gauge label running into the marker; it was moved below the arch and captured again | Checked | `dashboard-labels.png` |
| Entry page: "FINAL SCORE" and "not a probability of being correct" shown; "CONFIDENCE LEVEL" gone | Checked | `entry-final-score.png` |
| Review Queue in the browser (filter "ALL"): 22 score-card panels and no "Model Confidence" label. Each shows the stored suggestion, its final score, source and model version, and the "saved before the score card was stored" message | Checked | `review-queue-scorecard.png` |
| Error page on a database timeout: during the browser checks `/admin` hit the known connect timeout (ETIMEDOUT after about 22 s) several times. The page showed "This page could not be loaded… No changes were made" with Try again (`app/error.tsx`, added in Phase 7 but not triggered on demand then) | Observed | `admin-db-timeout-error-page.png` |
| Type check (`tsc --noEmit`) and `next lint` on the changed files | Clean | — |

All browser checks blocked every POST/PUT/PATCH/DELETE request. None was attempted.

**Note on the old rows.** None of the 44 saved classifications was made by the active model (`auto-20261126-141054`). By model (read-only query, 2026-12-06):

| Model | Source | Rows |
|---|---|---|
| `colab-20261123-013323` | rules + Colab model | 22 (the latest row of every entry, which is what the Review Queue shows) |
| `colab-20261122-235351` | rules + Colab model | 4 |
| `gemini-3.5-flash-lite` / `gemini-3.8-flash` | Gemini LLM | 11 + 1 |
| `rules-baseline` | rules only | 6 |

A stored final score can therefore differ from what the Classification page shows today for the same entry. The Review Queue labels every row with its model version and date for this reason. The Gemini rows come from an earlier version in which an LLM produced the classification. No code path writes such rows now: Gemini is referenced only in `lib/classification/explain.ts`, for optional explanation text. The rows are kept, not deleted.

**Not yet shown:** a score card for a newly saved classification in the Review Queue. All 44 stored classifications predate this change, so the Review Queue shows the "saved before the score card was stored" message for each. A stored score card appears only after an entry is created or saved again, which writes to the live database. It is part of the demonstration that needs approval (P7-3). DB14 and C12 cover the same path without a write.
