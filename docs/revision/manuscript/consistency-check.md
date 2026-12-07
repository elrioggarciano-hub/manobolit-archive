# Phase 8: cross-chapter consistency check

Date: 7 December 2026. Files checked: ch1- to ch5-changes.md (and the .docx files built from them).

## Figures

Every figure in the change documents was traced to code or saved evidence. Where a figure appears in more than one chapter, the value is the same everywhere.

| Figure | Meaning | Chapters | Source |
|---|---|---|---|
| 36.4% | Majority class (always Riddle) | 4, 5 | evidence/phase3/nested-cv-results.txt |
| 72.7% | Model alone, LOOCV; rules alone in-sample (4-genre normalisation) | 3, 4, 5 | same; evidence/phase1/active-model-metrics.txt |
| 77.3% ("77%") | Rules alone, 8-genre normalisation; deployed engine in-sample | 3, 4, 5 | same |
| 90.9% | Rules + model, w 0.5, no abstention, in-sample | 3, 4, 5 | same |
| 50.0% / 59.1% / 86.7% / 0.656 | Term-held-out: rules alone / deployed engine / correct among answered / macro F1 | 3, 4, 5 | same, rerun evidence/phase7/nested-cv-results-rerun.txt |
| 0.79 | Decision D5 (0.792 / 0.794 / 0.795): left as TO VERIFY | 3, 4 | evidence/phase1/active-model-metrics.txt |
| 7,355 | Model features, not Manobo words | 1, 4, 5 | active model artifact |
| 0.35, 3 words, w 0.5 | Threshold, minimum words, weight | 1, 3, 4, 5 | lib/classification/decision.ts (DECISION_CONFIG) |
| 266 / 198 | Lexicon rows / distinct forms | 4 | evidence/phase1/db-snapshot.txt |
| 1,297 / 524 (40.4%) / 406 / 110 / 116 / 0 | Vocabulary scan | 4, 5 | evidence/phase2/vocabulary-scan.txt |
| 21 recordings, 1,086 words | ASR evaluation set | 3, 4, 5 | evidence/phase5/asr-eval-set.txt |
| 118 tests, 116 passed, 2 need improvement | Sum of Table 11 | 4, 5 | evidence/phase7 suites |
| 0.00015 | In-app trainer vs scikit-learn probability difference (1.48e-4) | 4 | evidence/phase7/suite-test-auto-trainer.txt |

The 0.00015 trainer-vs-notebook difference is separate from the 1e-4 self-parity tolerance (PARITY_TOLERANCE) applied when a retrained model is promoted.

## Terms

| Term | Usage |
|---|---|
| Final score | Used in all chapters; defined in Ch1 1.7 as a blended score, not a probability (Ch2 2.2c gives the literature basis) |
| Confidence | Appears only inside quotations of the old text being replaced |
| In-sample / term-held-out | Defined in Ch1 1.7, described in Ch2 2.4 and Ch3, reported in Ch4 Table 9b and Ch5 findings 7 and answer 3 |
| Unclassified | Threshold 0.35 or fewer than three words, with a reason, in all chapters |
| Bisaya (Cebuano) | One language in the system; decision Q1 marked in Ch1 |
| Model feature | Replaces "vocabulary size" (Ch4 quotes the old label only to correct it) |

## Corrections made during the check

1. Ch3 cited Pratap et al. 2023 (the preprint) and Ch2 listed the 2024 journal article. Ch3 now cites 2024 and points to the full entry in Ch2.
2. Ch2 2.2(b) said that a retrained model is used only if it "reproduces the notebook's results". The notebook is not rerun on each retrain. The sentence now states the one-time trainer-vs-notebook check and the actual promotion rule: the system must reproduce the model's stored test predictions, and the model must beat the majority class (lib/classification/autoTrainer.ts).
3. Ch1 research question 3 said "when the entries used to build the rules are kept out of the test". The term-held-out evaluation removes keywords, not entries, so the question now reads "when rule keywords taken only from the entry being tested are removed".
4. Ch5 said that the translator works "to English or Bisaya and back". Only English to Manobo was tested in reverse, so the text now says that.

## Not reproducible

The figures in the old Ch5 answer 3 (1,240 words, 59.3%, 515 distinct, 40.6%) cannot be reproduced from the present data or code. Ch5 Change 5.3 replaces them with the scan figures and marks the old figures TO VERIFY.

## TO VERIFY marks per chapter

| Ch1 | Ch2 | Ch3 | Ch4 | Ch5 |
|---|---|---|---|---|
| 5 | 16 (12 of them are Table A cells) | 11 | 7 | 3 |
