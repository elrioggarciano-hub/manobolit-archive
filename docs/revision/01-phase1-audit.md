# Phase 1 — Project Audit (Panel verdict: Pass with Major Revision)

Audit date: 2026-12-04. Sources: repository at commit `74478d1`, live Supabase database (read-only
queries), `Manuscript_Chapter_1-5_Final nagud.pdf` (2026-11-30), `MANOBOLIT_REFERENCE (revised).pdf`,
`Dultra & Garciano (Manobo FolkSongs).docx`, `Dultra & Garciano (Oral Literature Pieces Datasets).docx`.
Evidence files are in `docs/revision/evidence/phase1/`.

## 1. Existing architecture

| Layer | Implementation |
|---|---|
| Frontend | Next.js 14 App Router, React 18, TypeScript, Tailwind; pages: `/`, `/explore`, `/archive/[id]`, `/classification`, `/translator`, `/dashboard`, `/about`, `/manual`, `/admin/*` |
| Backend | Next.js route handlers under `app/api/*` (classify, translate, entries, review, lexicon, ml/*) |
| Database | PostgreSQL on Supabase via Prisma 7 (`prisma/schema.prisma`, 14 app tables, migrations applied with `prisma db execute`) |
| Storage | Supabase Storage bucket `audio`, uploaded directly from the browser with the anon key |
| ML | Char 3–5-gram TF-IDF + Logistic Regression (Colab notebook, re-implemented in TS: `genreTrainer.ts`, `trainedModel.ts`); in-app fallback ensemble (Naive Bayes, word TF-IDF, char-n-gram centroids, k-NN) |
| Rules | `ClassificationRule` table (8 genre, 17 theme, 6 location rules), seed `data/classification-rules.json` |
| Translation | `lib/translation/engine.ts`: phrase match → word map (ParallelTranslation) → lexicon/affix lookup → IBM Model 1 suggestions |
| Auth | One shared admin password, HMAC-signed cookie (`lib/auth/session.ts`); no user accounts or roles beyond admin/visitor |

## 2. Live data (read-only snapshot, `evidence/phase1/db-snapshot.txt`)

- 22 entries, all `VERIFIED`: Riddle 8, Proverb 5, Folktale 4, Song 5. 21 have audio (Kadikiluman has none).
- Oral literature: Bunawan / San Andres (17). Songs: Trento; DB has 4 songs at Tudela, Kadikiluman at Sta Maria.
- LexiconEntry 300 rows: WEBONARY 158, WORD 108, PHRASE 12, PREFIX 12, SUFFIX 3, DIALECT_VARIANT 7.
- ParallelTranslation 257 rows; BibleVerse 7,825; Classification log 44; ClassificationReview 31 (all CONFIRMED).
- MLModelRegistry: active `auto-20261126-141054`; one `MLTrainingJob` stuck in `RUNNING`.
- No application audit-log table exists (`audit_log_entries` is Supabase Auth's internal table).

## 3. Verification of previously reported figures (Part 7.3 / 7.6)

| Figure | What it actually is | Status |
|---|---|---|
| **266 words** | 158 SIL Webonary rows + 108 archive WORD rows. Only **198 distinct Manobo forms** (duplicates/senses). | Verified source; the "266 words" wording is inaccurate — should be "266 lexicon rows, 198 distinct forms" |
| **7,355 vocabulary** | Number of character 3–5-gram TF-IDF **features** in the active model (length of `coef[0]`), built from transcription **and English translation** (e.g. features `" 1997"`, `" answ"`). Not Manobo words. | Verified — Table 9 of the manuscript mislabels it |
| **72.7%** | ML model alone, LOOCV on the same 22 entries (macro-F1 0.689). | Reproducible; but not an independent test |
| **77.3% / "77%"** | Two different numbers share this value: (a) rules alone LOOCV accuracy 0.7727; (b) coverage of the combined engine at threshold 0.35 (17/22 answered). | Reproducible; ambiguous — must be labelled separately |
| **90.9%** | Rules + ML (0.5/0.5) LOOCV on the 22 entries. | Reproducible but **not valid evidence of generalisation** (see §4) |
| **0.79** | Not found as a stored metric. Nearest stored values: rules-only macro-precision 0.7917 / macro-recall 0.7938, macro-F1 0.7781. | **Requires verification** — ask where 0.79 was reported |

## 4. Critical finding — rule terms were tuned on the evaluation entries

The genre rules contain words taken from the 22 archive entries themselves, e.g. RIDDLE keywords
`batong, uling, tubo, lubi, kahayag, damgo, anino, tabako, tu maintok pad, pag aslag`; FOLKTALE
`fairy, diwata, stream, native`; PROVERB `attitude, trust`; SONG `katribuhan, kamingaw`.
The default `framework-only` profile removes some of them; only `framework-strict` removes all.

Offline LOOCV (`evidence/phase1/eval-loocv-profiles.txt`):

| Rule profile | Accuracy | Macro-F1 |
|---|---|---|
| Strict (dataset-derived terms removed) | **40.9%** | 0.435 |
| Framework-only (used in production and in the 77.3% / 90.9% figures) | 72.7% | 0.818 |
| Full | 95.5% | 0.983 |

Also: the 0.5 weight was "validated" (0.3/0.5/0.7) and the 0.35 threshold chosen on the same 22
entries. Consequence: the panel's concern is justified. A new held-out test set of entries never seen by
the rule authors or the model is required; no such data exists in the repository or Downloads
(the dataset documents contain the same 22 pieces).

## 5. Status per panel requirement

| Requirement | Status | Notes |
|---|---|---|
| Real ML model (not hardcoded) | Implemented | LR model trained on verified data, auto-retraining, parity tests |
| Independent train/test split, unseen data | **Missing** | Only LOOCV on 22; no unseen entries exist |
| Transparent hybrid score (ML score, rule score, weights, final, confidence) | Partial | API returns `perModelScores`, `ruleWeight`; UI shows a mixed breakdown, not a clean formula card; "probability" vs "score" vs "confidence" not distinguished |
| Justified weights / threshold | **Missing** | Fixed a priori / chosen on same data |
| Abstention with explanation | Partial | Exists (0.35); reason text generic |
| Genre subgenres (lullaby, ritual, epic…) | **Missing, no ground truth** | Source study categorises songs only by theme (Nature, Family Life, Historical Struggle, Love & Courtship) |
| Genre keyword repository w/ description, literature ref, date, verification | Partial | Keywords are JSON arrays in `ClassificationRule`; no per-keyword metadata |
| Highlight detected keywords in lyrics | **Missing** | Matched terms listed, not highlighted in text |
| Location priority (lyrics → metadata → source) | Partial | Metadata only; lyric mentions ignored; no "Location Not Identified" source label |
| Theme explanation | Partial | Rule terms + k-NN neighbours available; supporting lyric lines not shown |
| Automatic translation on input | Partial | Translator page is debounced; Classification page translates nothing for custom text; entry form needs button |
| Phrase-level translation | Partial | Exists, but translated phrase text is re-tokenised and looked up again (double counting; capped with `Math.min`) |
| Coverage/quality indicators | Partial | Single "confidence" = coverage; no untranslated-word list in result, no quality indicator |
| English / Bisaya / Cebuano | Partial | `ceb` = Bisaya in code; no separate Cebuano field (see decision Q1) |
| Lexicon fields (definition, POS, example, dialect, source, verification) | Partial | No example sentence, dialect, verification status, reviewer, approval date |
| Lexicon expansion toward ~1,000 | **Missing** | 198 distinct forms; no import pipeline with provenance |
| Unknown-word extraction → pending queue | **Missing** | Validator flags UNREGISTERED words but nothing is stored |
| Duplicate / variant detection | Partial | Fuzzy matcher exists for classification; not applied to vocabulary |
| Admin vocabulary review, lexicon dashboard | Partial | Lexicon CRUD + learned suggestions; no approve/reject workflow or stats dashboard |
| Audio → transcription → analysis | **Missing** | Upload stores file only; classify uses typed text; `/api/admin/storage` called but does not exist |
| Recording ↔ lyrics ↔ results linkage | Partial | Single `LiteratureEntry` row; no transcription provenance (automatic vs manual) |
| Evaluation dashboard + history | Partial | Metrics stored per model in `MLModelRegistry.metrics`; no evaluation-run table, no independent-test runs |
| Audit log | **Missing** | Manuscript claims it exists |
| User management / roles | Missing (by design) | Single admin; "reviewer" stored as a string |

## 6. Other defects and inconsistencies found

1. `EntryForm.tsx` posts to `/api/admin/storage`, which does not exist (silently fails).
2. Audio is uploaded with the public anon key from the browser; bucket policy must be checked (Phase 5).
3. `MLTrainingJob` row stuck in `RUNNING`.
4. Song locations: source document lists songs 2–5 as Sta. Maria, Trento and song 1 as Sitio Dam, Brgy. Tudela; the DB has songs 1–4 at Tudela — **requires verification**.
5. Training corpus has 10 `author-written` documents (MYTH/EPIC/LEGEND/CHANT/FOLKTALE) used by the in-app fallback models; they are not field data and must be disclosed or excluded.
6. Manuscript says "Every change made by the administrator is recorded in the audit log" — not implemented.
7. Manuscript Table 9 "Vocabulary size 7,355" — mislabelled (see §3).
8. Reference lists differ between `MANOBOLIT-FINAL-…(3).docx` (contains unverifiable items, e.g. "Andress 1985, *Classification of themes and values…*", "Fishman 2021 revised ed.") and the revised PDF list (mostly standard verifiable works). The authoritative file must be confirmed.
9. Catipay & Curato / Maravilla author initials and institution names differ between versions.

## 7. Prioritised roadmap

| Phase | Work | Depends on |
|---|---|---|
| 2 | Migrations (additive only): `EvaluationRun`, `AuditLog`, `PendingVocabulary`, lexicon provenance/verification columns, `GenreKeyword` (per-term metadata, migrated from rule JSON), `Recording`/transcription provenance; fix `/api/admin/storage`; clear stuck job | — |
| 3 | Frozen dataset versions; grouped/stratified evaluation; nested-CV choice of weight & threshold; strict-profile rules as the reported rule baseline; independent test runner storing `EvaluationRun`; transparent score card + abstention reasons; keyword highlighting; lyric-mentioned locations | Held-out data (Q3) for the independent test |
| 4 | Fix phrase/word double counting; coverage vs quality indicators; untranslated-word list; auto-translate on Classification page and entry form; pending-vocabulary extraction, duplicate/variant check, approve/reject UI, lexicon dashboard; import pipeline with source attribution | Sources & licence (Q4), Cebuano decision (Q1) |
| 5 | Audio upload page → manual transcription workflow linked to recording → classify/translate; ASR only if a model supporting Agusan Manobo is verified and tested | ASR decision (Q5) |
| 6 | UI: results page (cards/tabs), evaluation dashboard, lexicon dashboard, vocabulary review | 2–5 |
| 7 | Test table execution, screenshots, evidence | 2–6 |
| 8–9 | Manuscript Ch. 3 → 4 → 1 → 2 → 5, compliance report | 7 |

## 8. Missing resources

1. The **System Revision Checklist** (Sections 1–5) referenced in the instructions — not found on disk.
2. Which manuscript file is authoritative (PDF `Manuscript_Chapter_1-5_Final nagud.pdf` or a DOCX).
3. **Held-out test material**: new Agusan Manobo pieces with expert-assigned genre/theme that were never used to write rules or train the model.
4. Verified vocabulary sources for expansion and their licences (SIL Webonary Agusan Manobo export/permission; any printed dictionary; field word lists).
5. Literature defining Manobo folk-song subgenres, and expert labels for the 5 songs if subgenres are kept.
6. Source of the "0.79" figure.
7. Confirmation of song recording locations (Tudela vs Sta. Maria).
