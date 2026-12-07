# Phase 3 progress: transparent classification and honest evaluation

Date: 2026-12-04. Scope: panel priority 1 (independent evaluation without leakage; a transparent score showing ML score, rule score, weights, final score, confidence and abstention; a justified way to choose the weight and threshold; a genre keyword repository with highlighting; location priority; theme explanation) and priority 5 (evaluation dashboard and history).

The only schema change is additive: migration `20261204_revision_phase3` adds the `RuleTerm` table. No records were deleted or edited. The production decision settings (w = 0.5, τ = 0.35) were **not** changed; see the decisions in section 5. Nothing has been committed to git.

Status key: **Verified** = tested, evidence linked. **Implemented, not yet exercised** = compiles, no live run yet. **Blocked** = waiting for data or an answer.

## 1. Status

| # | Item | Status | Evidence (in `evidence/phase3/`) |
|---|------|--------|----------|
| 1 | Nested leave-one-out evaluation. In each outer fold, w and τ are chosen on the other 21 entries only: w by inner macro-F1, τ by minimum risk (errors + 0.5 × abstentions) / n | Verified; 5 runs saved as EvaluationRun (protocol NESTED_CV) | `nested-cv-results.txt`, `nested-cv-predictions.json`, `eval-nested-run.log` |
| 2 | Term-held-out protocol: in fold *i*, every rule term that occurs only in the held-out entry (and the entry being scored) is removed, because such a term could not exist for unseen text | Verified | `nested-cv-results.txt`, variants `*-termLOO` |
| 3 | Frozen dataset snapshot: ids, labels, content hashes, the rule scores of every profile and the matched terms | Verified | `eval-dataset-snapshot.json` (fingerprint `20e1e1df…`) |
| 4 | Score card on every classification: rule score, ML score, both weighted contributions and the final score for each genre; the formula; the threshold; the minimum word count; reasons for abstaining; warnings (no rule evidence; rules and ML disagree; in-app models used instead of the trained model) | Verified: unit tests, API on all 22 entries, browser | `decision-tests.txt` S1–S4; `classify-api-check.txt` (arithmetic correct and genre = score-card decision on 22/22); `ui-checks.txt` U1–U2; `ui-decision-details.png` |
| 5 | Matched rule terms highlighted in the Manobo text and the translation; terms that matched only after normalisation are listed, never placed at a guessed position | Verified | tests H1–H2; API check (highlight counts per entry) |
| 6 | Location priority: a place named in the text → recorded metadata → the source citation → "Location Not Identified". Only capitalised whole-word gazetteer names count; a name shared by two places is ambiguous and not used | Verified | tests L1–L4; API check: all 22 entries resolve from recorded metadata (no place name occurs in any text) |
| 7 | Theme explanation: matched theme-rule terms, the similar archive entries that carry the theme, and two disclosures: the theme is this entry's own verified label (in-memory entry), or it came from training-corpus documents | Verified | API check: 63 theme explanations on the 22 entries carry the "own verified theme" disclosure; 0 came from corpus documents |
| 8 | Keyword repository (`RuleTerm`): 904 terms (444 genre, 460 theme) with language, provenance, citation and notes. Computed at read time: which rule profiles use the term, and how many verified entries contain it, by genre. Sync on rule create/edit and on discovery approval; terms removed from a rule are kept as history | Verified | `rule-terms-summary.txt`; `ui-checks.txt` U3–U5; `ui-keyword-repository.png` |
| 9 | Keyword repository admin UI (Classification Rules tab): filters (rule type, genre/theme, language, provenance, profile status, "only in its own genre", removed terms), language/provenance editing, citation/notes editor | Verified (read-only; nothing saved) | U3–U5 |
| 10 | Evaluation history API (`GET /api/ml/evaluations`, `/api/ml/evaluations/:id`, admin only) and the **Evaluation History** admin tab: metrics for each system, confusion matrix, per-genre P/R/F1, prediction for each entry | Verified | U6–U7 (the matrix shown matches the API: [[3,0,0,1],[0,5,0,0],[0,1,7,0],[0,0,0,5]]); `ui-evaluation-history.png`; 401 without a session, 404 for an unknown id |
| 11 | Hold-out test runner (`npm run eval:holdout -- --file …`): trains on all verified entries and tests only on supplied pieces. Rejects items with an untrained label, no text, a repeated id, or text equal or nearly equal (5-gram Jaccard ≥ 0.8) to a training entry. Reports 6 systems, including the decision exactly as deployed. Records the file's SHA-256. A file marked `synthetic` is never saved | Pipeline verified with a **synthetic** file only; EvaluationRun count 8 before and after | `holdout-runner-synthetic.txt` |
| 12 | Real hold-out test | **Blocked** by Q3: no labelled pieces kept out of development exist | — |
| 13 | Subgenres | **Blocked** by Q5: no subgenre labels and no cited subgenre scheme. Not invented | — |

## 2. Results (all figures read from `nested-cv-results.txt`; N = 22 verified entries)

Classes: FOLKTALE 4, PROVERB 5, RIDDLE 8, SONG 5. "UNCLASSIFIED" counts as an error in accuracy. Accuracy is shown as a percentage; macro-F1 in brackets.

| Rule scores used | Majority | Rules only | ML only | Hybrid w 0.5 / τ 0.35 | Hybrid, nested selection | Hybrid w 0.5, no abstention |
|---|---|---|---|---|---|---|
| framework-strict, term-held-out | 36.4% | 9.1% (0.129) | 72.7% (0.689) | 13.6% (0.193) | 54.5% (0.601) | 54.5% |
| framework-only (production), term-held-out | 36.4% | 50.0% (0.563) | 72.7% (0.689) | 59.1% (0.656) | 50.0% (0.509) | 72.7% |
| framework-strict | 36.4% | 40.9% (0.435) | 72.7% (0.689) | 40.9% (0.435) | 77.3% (0.713) | 77.3% |
| framework-only (production) | 36.4% | 72.7% (0.795) | 72.7% (0.689) | 77.3% (0.859) | 90.9% (0.902) | 90.9% |
| framework-only, old 8-genre normalisation | 36.4% | 77.3% (0.842) | 72.7% (0.689) | 68.2% (0.803) | 90.9% (0.902) | 90.9% |

What this shows:

1. **The previously reported figures reproduce, and their origin is now known.**
   - ML 72.7%: ML-only LOOCV.
   - Rules 77.3%: production rules with the old 8-genre normalisation.
   - Hybrid 90.9%: the w = 0.5 blend without abstention.
   - "77% answered, all correct": the w 0.5 / τ 0.35 decision with production rules. It answers 77.3% of entries, all of them correctly.
   - "0.79" is most likely the production rules' macro-F1 of 0.795. **This needs your confirmation.**
2. **All of those figures come from the entries the rule terms were partly written from.** In the keyword repository, 42 genre terms used in production occur only in verified entries of their own genre; 36 of them are also used by the strict profile.
3. **When such terms are held out, the rules add nothing measurable over ML.** The best hybrid (w = 0.5, no abstention) equals ML alone at 72.7% with production rules, and falls to 54.5% with strict rules. The fixed τ = 0.35 abstains on most entries (coverage 31.8–68.2%).
4. **Weight selection.** Selection inside the folds mostly picks a low rule weight (w = 0.1–0.2) and τ = 0. τ = 0 holds for abstention costs c = 0.3, 0.5 and 0.7. Run once on all entries (the deployable choice), it selects w = 0.2, τ = 0 (production) or w = 0.1, τ = 0 (strict). Both use LOO ML probabilities but in-sample rule scores, so even these choices are optimistic.
5. **Source and genre are confounded.**
   - All 5 SONGs come from Maravilla (2024); all other genres come from Catipay & Curato (2024).
   - Leave-one-source-out CV is therefore impossible, because holding out a source removes whole classes.
   - SONG predictions may rely on source style rather than genre. This must be stated as a validity threat.
6. **No figure here is an independent test.** Only a HOLDOUT_TEST run (item 11) on new labelled pieces would be one.

## 3. Defects found and fixed in this phase

1. **Rule scores normalised over the wrong genre list.** The training dataset export (`lib/classification/verifiedDataset.ts`) normalised rule scores over the 8 fallback-corpus genres, while `/api/classify` uses the verified genres. Both now use the verified genres. Effect: production rules go from 77.3% (8 genres) to 72.7% (4 genres).
2. **Titles fed into the rule engine** (`lib/classification/engine.ts`), against the policy that classification uses only the text. Removed.
3. **Undisclosed self-evidence in themes.** An entry's own verified theme (the entry is in the k-NN memory) was presented as evidence. It is now disclosed on every theme where it applies.
4. **"Confirmed" badge.** The Classification page labelled any score of 60% or more as "Confirmed", even when the location came only from recorded metadata. Relabelled "High score (not a confirmation)", with matching changes to "Moderate score" and "Low score — needs review", in English, Filipino and Cebuano. **The Manobo (msm) string still says "Kumpirmado" and needs a Manobo speaker. The Filipino and Cebuano wording should be checked by a native speaker.**
5. **Stale code comments.** Comments claimed "90.9% identical for rule weights 0.3/0.5/0.7" (`ruleMlBlend.ts`, `hybrid.ts`). Replaced with the verified figures and a pointer to the evidence.
6. **Dev-server finding (not a code defect).** A dev server started before `prisma generate` returned HTTP 500 on `/api/ml/rules/terms`. Restarting it fixed this. Production builds generate the client.

## 4. Pre-existing issues noted, not changed

- No `favicon.ico` (browser 404). A hydration warning comes from the inline theme script in `app/layout.tsx`.
- The k-NN theme memory includes author-written training-corpus documents. It contributed nothing to the 22 entries checked, but it could for new text.
- The 3 NESTED_CV runs saved before term-held-out was added remain in the history, next to the 5 new ones. They show the same figures for the same variants.

## 5. Decisions needed from the researchers

| # | Decision | Options | What the evidence supports |
|---|----------|---------|----------------------------|
| D1 | Deployed weight and threshold | (a) keep w 0.5 / τ 0.35, labelled "set a priori"; (b) adopt the selected w 0.2 / τ 0 | (b) is the justified method the panel asked for. Note that τ = 0 means the system never abstains on score, only on too little text |
| D2 | Rule profile in production | framework-only (current) or framework-strict | Strict excludes more corpus-tuned terms, but 36 of its terms still occur only in their own genre |
| D3 | How to report the rules' contribution | Report the term-held-out result as the main finding, or as a robustness check | Leaving it out would overstate the hybrid. The panel's leakage concern is exactly this |
| D4 | The 42 production terms that occur only in their own genre | Review each one (keep with a literature citation, or move to the corpus-tuned exclusion list) | The repository UI lists them (filter "only in its own genre" + "used in production") |
| D5 | "0.79" | Confirm it is the rules' macro-F1 (0.795) | — |

Still open from Phase 1: Q1 (Bisaya vs Cebuano), Q2 (authoritative manuscript), **Q3 (hold-out data)**, Q4 (lexicon sources and licences), **Q5 (subgenre literature)**, Q6 (MMS speech recognition), Q7 (song locations).

## 6. How to re-run

```
npm run test:decision                       # 14 unit tests (score card, selection, metrics, location, highlighting)
npm run eval:nested                         # nested CV + term-held-out; writes evidence/phase3 and EvaluationRun rows
npm run eval:nested -- --no-save            # same, without database writes
npm run eval:holdout -- --file x.json --dry-run
npx ts-node -P scripts/evaluation/tsconfig.json scripts/evaluation/check-classify-api.ts http://localhost:3100
npx ts-node -P scripts/evaluation/tsconfig.json scripts/evaluation/sync-rule-terms.ts
```
