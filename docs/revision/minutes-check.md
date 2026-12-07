# Check against the official minutes (F-TGN-004, defense of 2026-12-01)

Date of check: 2026-12-06, after Phase 7. Each of the 16 items in the minutes' table, plus the points in the summary paragraph that have no table row, was checked against the current code and the saved evidence. Status:
- **Met**: implemented and verified by an executed test or a browser check.
- **Partly met**: some of the resolution is done, and the missing part is named.
- **Not met**: the resolution is not done; the blocker is named.

## 1. The 16 items

| # | Panel's resolution (short) | Status | What exists, with evidence | What is missing |
|---|---|---|---|---|
| 1 | Separate test set not used in training; show classification of a new uploaded entry | **Partly met** (2026-12-07) | First hold-out test: 5 pieces printed in Diansig et al. (2024), *Leksika* 18(2), 81–94 (1 folk song, 1 riddle, 3 proverbs; genre as labelled by the authors), never used for rules, training or weights (`docs/revision/evidence/holdout/leksika-2024.json`). Before the change: deployed system answered none (0/5), ML alone 1/5 (RIDDLE for everything). After adding form features to the model (`c619e6a`) and setting the rule weight to 0 when no genre rule matches (`87aa4fe`): ML alone 4/5; deployed 3 correct, 1 wrong (the riddle, called a proverb), 1 not answered (the song) | (a) Only 5 items, and the riddle and song may be another Manobo variety ("wayig" for water; the archive has "wuhig"). (b) The items were seen before the form features were designed, so the test is no longer blind: new expert-labelled pieces are still needed (Q3). (c) Saved as EvaluationRun cmxd82idw0001x0urx4i01oo4 (HOLDOUT_TEST); before/after outputs in `evidence/holdout/`. Active model auto-20261207-121006 (retrained on the live site by the researchers). (d) Final scores of the answers are 0.350–0.368, and a Bible verse (not oral literature) now also gets a genre (Proverb, 0.364; `evidence/form-features-20261207/c9-bible-verse-recheck.txt`). (e) Manuscript: Ch1 1.2, 1.5; Ch3 3.6, 3.7, 3.16, 3.20, 3.23 (form features, λ = 0 when no rule matches); Ch4 Tables 9, 9b, 9c, new 9d; Ch5 findings 6–7, conclusions 6–7, recommendations 10, 17. Output: Manuscript_Chapter_1-5_REVISED_v2_*.docx/pdf |
| 2 | Show rule score, model score and final decision for every result | **Met** (fixed 2026-12-06) | Classification page: score card per genre (rule, ML, weights, final), chart, abstention reason (Phase 6 R1–R13; Phase 7 C2/C4/C6). The classification saved at upload now uses the same decision (`lib/classification/decide.ts`) and stores the score card. The Review Queue shows rule / ML / final instead of "Model Confidence". The entry page shows "Final score" with its two components. Verified: C12 22/22 identical, R9, DB14 ([minutes-fixes.md](minutes-fixes.md)) | The 44 classifications saved before the fix have no stored rule/ML split; the Review Queue says so. They get one when the entry is saved again |
| 3 | Keyword list per genre **based on related literature**; highlight detected keywords in the lyrics | **Partly met** | Highlighting in the lyrics: done (Phase 3 H1–H2; report "Score card & evidence" tab). Keyword repository: 444 genre terms with filters | **Updated 2026-12-07:** 15 genre terms have source and page (all content words in a Table A description), 94 marked DISCOVERED_FROM_ENTRIES (evidence/ruleterm-citations-20261207/); 335 genre and 460 theme terms still NOT_RECORDED. Before: 0 of 904 had a citation. 342 of 444 genre terms occur in none of the 22 texts (the panel's exact complaint). 42 production terms occur only in entries of their own genre, i.e. were taken from the data (D4). Needs the literature sources (Eugenio 1993, Andres 1985, …) with pages |
| 4 | Show criteria and evidence for theme, genre and location on the result page | **Met** | Report tabs: genre rules and highlighted terms, theme evidence, location with its basis (recorded / named in text / source / not identified). Phase 6 R1–R13; Phase 7 C7–C8 | Caveat for the manuscript: every theme shown for an archive entry is supported by the entry itself being in the model's memory (63/63, C8) |
| 5 | Raise lexicon coverage; recompute the confidence; identify words with no equivalent | **Partly met** | The confidence is recomputed as coverage, with a stated formula and quality labels (Verified phrase / Partial / …). Untranslated words are listed (Phase 2, Phase 7 T2/T4/T7) | Coverage itself is unchanged: 198 distinct forms; 0 queued words approved yet. The "many errors" in English cannot be fixed without verified sources. 100% on archive texts only means each text is stored as its own pair (Phase 6 finding) |
| 6 | Translate automatically while typing | **Met** | Translator: 400 ms debounce, no button (`TranslatorClient.tsx` lines 93–104; screenshot `phase7/ui-translator-phrase.png`, typed then captured). Classification page and entry form also translate automatically (Phase 4) | — |
| 7 | Expand from 266 toward ~1,000 words by extracting words from all songs and oral literature | **Partly met** | All 22 texts scanned: 406 candidate forms (1,297 tokens) in the review queue (Phase 2) | Lexicon is still 198 distinct forms. The 406 are not 406 new words (particles, names and loans are included), and none has a meaning yet. ~1,000 also needs an existing dictionary source with a licence (the summary's "integrating existing Manobo dictionaries"; Q4). The importer is ready and tested (Phase 4, test:import) |
| 8 | New uploads detect new words automatically; keep only words not yet recorded | **Met** (unit-tested; not run end-to-end) | Creating or editing an entry calls `scanEntryForVocabulary` (`app/api/entries/route.ts`, `[id]/route.ts`). Known words are skipped, and new forms go to the queue only (test:vocabulary V1–V6, M1–M3) | An end-to-end run needs a real test entry (P7-3) |
| 9 | Duplicate check before saving | **Met** | Same-form refusal (409), unique index, spelling and affix hints with no automatic merge (test:vocabulary D1–D5; test:database DB3, DB6, DB11) | — |
| 10 | Admin queue: approve, edit, reject | **Met** | Admin › Vocabulary Review; approve / reject / edit, with reviewer and audit log (DB4–DB7; API R6–R7) | No real word approved yet (needs meanings from a speaker or source) |
| 11 | Lexicon dashboard: total words, newly added words, sources | **Met** | Admin › Vocabulary Review dashboard: 198 distinct forms, 266 original rows, reviewed additions, rows by source, latest additions (`phase7/ui-admin-vocabulary.png`) | It sits in the admin area; it is not a public page (the minutes do not say which) |
| 12 | Link uploaded audio to analysis through transcription or manual lyrics before classification | **Met** (manual lyrics) | Lyrics typed while listening, with provenance (MANUAL_FROM_RECORDING), transcription player in the editor, recording shown in the classification report (Phase 5, Phase 6) | Automatic transcription: no speech model exists for Agusan Manobo (Phase 5). The system says so; it is not claimed |
| 13 | Full demonstration: upload a new recording → lyrics → classification → results | **Not met** (not demonstrated) | Every step exists | Needs (a) a new recording and its lyrics from the researcher, and (b) approval to create that entry in the live database (P7-3). The result saved at upload now carries the same score card as the Classification page (item 2, fixed) |
| 14 | Show the final-score formula and when the system abstains | **Met** | Score card formula, threshold, minimum words, abstention reason (test:decision S1–S4; Phase 7 C2, C3, C10) | — |
| 15 | Evaluation page or report with confusion matrix, precision, recall, F1 | **Met** | Admin › Evaluation History: per-run P, R, F1 (macro and weighted, defined), confusion matrix and predictions (`phase7/ui-admin-evaluation.png`) | — |
| 16 | Save and present the actual test results behind 72.7%, 77%, 90.9% and 0.79 (test set, date, results) | **Partly met** | All four come from the active model's notebook metrics (leave-one-out on the 22 entries): 72.7% = ML alone; 77.3% = rules alone, and also the share of entries answered at τ 0.35; 90.9% = rules + ML. Re-computed and saved as dated runs with a dataset fingerprint; the rerun is identical (Phase 3, Phase 7) | (a) None of them is a test result: the same 22 entries were used to write the rules and choose the weight and threshold. (b) Dashboard relabelled 2026-12-06 (§2): the figures are now called in-sample and "not an independent test", 7,355 is "Model features (not words)", and the stricter saved estimate is shown next to them (59.1 / 50.0 / 72.7, run yk8g8u4l). (c) "0.79": the same metrics block holds rules-only macro precision 0.7917 and macro recall 0.7938; Phase 3 also found a rules macro-F1 of 0.795. Which one the manuscript meant needs your confirmation (D5) |

## 2. Found during this check: the Dashboard (fixed 2026-12-06, see [minutes-fixes.md](minutes-fixes.md))

`/dashboard` (public) shows the active model's notebook metrics:
- System accuracy 90.9%, precision 0.917, recall 0.906, F1 0.902;
- "Rules alone 77.3% · ML alone 72.7%";
- "When confident (77% of entries) it is right 100% of the time";
- the caption "Out-of-sample Leave-One-Out Cross-Validation (LOOCV, N=22)";
- **"Vocabulary Size: 7,355"**: the number of character and word n-gram features in the model, not a count of Manobo words.

This page is the visible source of the figures the panel questioned. The Phase 6 audit checked layout and contrast, not these numbers. Before the manuscript is revised, it should:
- call the evaluation in-sample;
- relabel 7,355 as model features;
- point to Evaluation History for the honest estimates.

The numbers themselves would not change, only their labels.

**Done.** Heading "Accuracy on the Archive Entries", gauge "IN-SAMPLE · LOOCV", "Model features (not words)", the caption "Not an independent test…", and the stricter estimate from the saved run (browser check: `evidence/minutes-fixes/dashboard-labels.png`).

## 3. Summary-paragraph points with no table row

| Point | Status | Note |
|---|---|---|
| "More specific Manobo folk song classifications" | **Not met** | The source study labels the 5 songs by theme only. No lullaby, ritual or other subgenre labels exist, so there is nothing to train or test on (Q5). Needs subgenre definitions from the literature and labelled songs |
| "Clarify the translation process from Manobo to English, Bisaya, and Cebuano" | **Needs your decision** | The minutes list **Bisaya and Cebuano separately**. The system treats Bisaya as Cebuano (one language, code `ceb`; Q1). Either the manuscript explains that Bisaya here means Cebuano, or a second target is needed, which would require a source of Bisaya translations distinct from Cebuano |
| "Identify the source of the 7,355-word vocabulary" | **Partly met** | Found and reproduced: the model's feature count (char 3–5-grams + words over transcription and English; `test:auto-trainer` prints "7355 features"). The Dashboard now labels it "Model features (not words)" (§2, fixed). The manuscript must say the same |
| "Integrate existing Manobo dictionaries" | **Partly met** | SIL Webonary (158 rows) is integrated. An importer for further dictionaries with citation and licence exists. No new source imported (Q4) |
| Title: "…A **Rule-Based** Digital Classification…" | For the manuscript | The system is now rules + ML; ML alone outperforms the rules in the honest evaluation. The title was not changed (it needs your approval) |

## 4. Fixable now without new data or decisions (both done 2026-12-06)

1. **Dashboard labels** (§2): in-sample wording, "model features" instead of "Vocabulary Size", link to Evaluation History. No numbers change.
2. **One decision path** (items 2 and 13): make the classification saved at upload use the same score card as the Classification page (rule, ML and final per genre; abstention reasons; the 3-word minimum). Show that breakdown in the Review Queue instead of "Model Confidence". Existing saved rows stay as they are.

Both were implemented and verified. See [minutes-fixes.md](minutes-fixes.md): test:api 43 passed / 2 need improvement / 0 failed, test:database 14/14, no rows changed.

## 5. Blocked on you or the researcher

- **Q3**: new expert-labelled pieces never used for training (items 1, 13), and a new recording with its lyrics (item 13).
- **Literature sources** for the genre keywords, with pages (item 3, D4). Subgenre definitions and labels (Q5).
- **Meanings** for queued words from a speaker, and a licensed dictionary source (items 5, 7; Q4).
- **Q1**: is Bisaya = Cebuano?
- **D5**: which figure "0.79" was.
- **P7-3**: approval to create one test entry and upload one recording in the live system for the demonstration.
