# Phase 4 progress: automatic translation and lexicon import

Date: 2026-12-04. Scope: panel priority 2 (automatic, debounced translation; phrases before words; coverage and quality indicators; English / Bisaya / Cebuano) and the remaining part of priority 3 (bringing vocabulary from cited sources into the review queue).

Phase 2 already delivered these parts of the priorities (see [02-phase2-progress.md](02-phase2-progress.md)):
- the translation pipeline: phrases before words, each word counted once;
- coverage and quality indicators, and the list of untranslated words;
- the pending vocabulary queue, duplicate hints, approval and the dashboard.

This phase builds on them. No schema changes. No database records were added, edited or deleted. Every live-database test used a dry run or a rolled-back transaction. Nothing has been committed to git.

## 1. Status

| # | Item | Status | Evidence (in `evidence/phase4/`) |
|---|------|--------|----------|
| 1 | Shared debounced translation hook: one request 600 ms after the last change; a newer change cancels the older request | Verified (browser) | `ui-checks.txt` U2: 28 characters typed → exactly 2 requests (English and Bisaya), both for the full text |
| 2 | Classification page, custom text: a Manobo text box (previously there was none). English and Bisaya (Cebuano) appear automatically with coverage, quality and untranslated words. The English stays editable, and the page states which English the classification used. Classify is disabled while the English is still being produced | Verified | U1–U6, U12; `ui-classification-auto-translation.png` |
| 3 | Entry form: automatic English and Bisaya **suggestions** under the fields. A field is never filled by itself. "Use this translation" inserts on click and asks before replacing existing text. With text already present, the suggestion is available on request ("Compare with the automatic translation") | Verified, without saving | U8–U9, U11; `ui-entry-form-suggestions.png` |
| 4 | Insertion blocked when nothing was translated (0% coverage, where the output only repeats the Manobo words). The Classification page then sends no English and says so | Verified | U11, U12 |
| 5 | Entry form: "Auto-Translate (Manobo)" now asks for confirmation before writing a lexicon rendering into the Manobo title or transcription, which is primary data | Verified (dismissed → unchanged) | U10 |
| 6 | Messages report coverage, not "confidence": e.g. "4/4 words found in the lexicon — coverage, not accuracy" | Verified | U9 |
| 7 | Riddle answers removed from phrase pairs before matching (see §2) | Verified | `translation-pipeline-tests.txt` T8; `riddle-answer-api-check.txt` |
| 8 | Lexicon import pipeline (`npm run import:vocabulary`). Accepts CSV or JSON from a **cited source**; source id, citation, licence/permission and importer name are required. It writes only to the pending queue, with the source's glosses as proposals. Checks: already in the lexicon (and whether the source's gloss differs), already pending, decided earlier, repeated word (another sense), multi-word, no meaning. Duplicate hints use the Phase 2 rules. A re-import replaces that source's evidence and never double counts | Verified: 11 unit tests; live dry run; live rollback test | `import-tests.txt`; `import-live-checks.txt` (pending rows 406 → 406 after rollback) |
| 9 | Vocabulary Review shows imported evidence as "Listed in: ‹citation›". A dictionary listing is never pre-filled as a usage example | Implemented (display); covered by the rollback sample | — |
| 10 | Classification page badges. Old: "✓ Archival Record (Validated)" and "✓ Validated" next to machine predictions. Now: "Archive entry · recorded genre: …" and "Machine prediction · not reviewed by a human" | Verified | U7 |
| 11 | Real lexicon import | **Blocked** by Q4: no source with a known licence has been supplied | — |

## 2. Defect found and fixed: riddle answers in translations

8 of the 257 `ParallelTranslation` rows are riddles whose stored English ends with the editor's answer. Example: "…when it's big, it looks like a worm. answer: batong (beans)". The Manobo side has no answer. Two consequences:
- Translating a riddle **gave its answer away**: "Inggad pusilon, buhi gihapon" → "Even if you shoot it, it will be still alive. answer: anino (shadow)".
- The English could never match typed input.

The records were **not** edited. Instead, the pipeline removes "Answer: …" / "Tubag: …" from both sides of a phrase pair before matching (`lib/translation/pipeline.ts`). Results:
- the riddle now translates to "Even if you shoot it, it will be still alive.";
- the English translates back to the Manobo phrase (10/10 words).

**Needs verification:** the row "Si marites maputi kan bana din maitom" has 7 Manobo words, but its English has three clauses ("…is white, her husband is red, her son is black"). The Manobo side may be incomplete.

## 3. Findings recorded, not changed

- **Bisaya coverage is low.** For the riddle above, Manobo→Bisaya translates 0 of 4 words. The learned suggestion `Inggad → bisan` is shown but, by design, not counted. English→Bisaya translated 3 of 10 words. The interface shows these figures as they are.
- The internal phrase label `BIBLE_CORPUS` is also used for archive phrases. It is never shown to users: the interface shows each phrase's own reference (e.g. "Uling (Charcoal)"). It only matters for the code's internal statistics.
- The Filipino and Cebuano wording added in Phase 3 still needs a native-speaker check. The Manobo confidence label still says "Kumpirmado".

## 4. Decisions needed

| # | Question | Recommendation |
|---|----------|----------------|
| Q1 | Are "Bisaya" and "Cebuano" in the panel's comments the same language? | The app already treats them as one language: ISO 639-3 `ceb`, labelled "Bisaya (Cebuano)", native name *Sinugbuanong Binisaya*. If the panel meant two languages, a separate field and data source would be needed, and no such data exists in the archive. |
| Q4 | Which vocabulary sources may be imported, and under what licence? | Supply the file and its citation and licence; the import then runs with `--dry-run` first, for your review. |

## 5. How to re-run

```
npm run test:translation    # 8 pipeline tests (T8 = riddle answers)
npm run test:import         # 11 import tests (synthetic forms)
npm run import:vocabulary -- --file list.csv --source-id my-source-2026 --citation "…" --licence "…" --by "…" --dry-run
npm run import:vocabulary -- … --rollback-test   # writes inside a transaction, checks, rolls back
```
