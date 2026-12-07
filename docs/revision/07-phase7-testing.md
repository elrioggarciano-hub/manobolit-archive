# Phase 7: testing

Date: 2026-12-04 to 2026-12-06. Scope: the panel's Part 12 and the Phase 7 tasks:
- functional, integration and database tests;
- ML evaluation and translation tests;
- new recordings;
- actual reports and screenshots.

**How the tests were run.** The development server shares the production Supabase database, so every test was built so that it could not change real records:
- database tests run inside transactions that are always rolled back;
- API tests send only read requests, or requests that are refused before anything is written (no session, failed validation, unknown id);
- browser checks block every write request.

Row counts of all affected tables were compared before and after each run, and they were equal every time. No test input was typed in by hand: Manobo words, phrases and texts were read from the database at run time (lexicon, translation table, pending queue, archive entries, Bible verses).

**Status words.** "Passed" means the test was executed and its check succeeded, and the evidence file shows the output. "Needs Improvement" means it was executed and the behaviour falls short of the requirement. "Not run" means it was not executed; the reason is given. Nothing is marked Passed without execution.

## 1. Summary

| Suite | Command | Result | Evidence (in `evidence/phase7/`) |
|---|---|---|---|
| API integration tests (new) | `npm run test:api` (needs the server running) | 42 run: 40 Passed, 2 Needs Improvement, 0 Failed | `test-api.txt` |
| Database tests (new) | `npm run test:database` | 13 run: 13 Passed | `test-database.txt` |
| Decision layer | `npm run test:decision` | 14 Passed | `suite-test-decision.txt` |
| Translation pipeline | `npm run test:translation` | 8 Passed | `suite-test-translation.txt` |
| Vocabulary extraction and duplicate hints | `npm run test:vocabulary` | 14 Passed | `suite-test-vocabulary.txt` |
| Lexicon import | `npm run test:import` | 11 Passed | `suite-test-import.txt` |
| Transcription, WER/CER, provenance | `npm run test:transcription` | 12 Passed | `suite-test-transcription.txt` |
| In-app trainer vs the Colab notebook | `npm run test:auto-trainer` | Passed | `suite-test-auto-trainer.txt` |
| Rule/ML blend | `npm run test:unit` | Passed | `suite-test-unit.txt` |
| Reproducibility of the saved evaluation | `npm run eval:nested -- --no-save` | Identical to the saved run | `eval-nested-rerun.txt`, `nested-cv-results-rerun.txt` |
| Earlier phases (still valid for the current code) | Phase 5 live API checks L1–L10; Phase 6 browser checks R1–R18 | Passed | `../phase5/live-api-checks.txt`, `../phase6/ui-checks.txt` |

`tests/integration.test.ts` (`npm test`) was **not run**. It creates and deletes a real archive entry and a real review in the production database. `test:database` replaces it: it covers the same saving and retrieval, but inside rolled-back transactions.

## 2. Test table (§12.5)

**12.1 Functional**

| Test ID | Feature | Test input | Expected result | Actual result | Status |
|---|---|---|---|---|---|
| A1 | Login | Wrong password | 401, no cookie | 401, no cookie | Passed |
| A2 | Login | Empty body | 401 | 401 | Passed |
| A3 | Login | Password from `.env` (not printed) | 200, HttpOnly session cookie | 200; HttpOnly, SameSite=Lax | Passed |
| A4 | Authentication | Admin reads (evaluations, vocabulary, audit, transcribe) without a session | 401 each | 401 ×4 | Passed |
| A5 | Authentication | Same reads with the session | 200 each | 200 ×4 | Passed |
| A6 | Authentication | Session cookie with one character changed | 401 | 401 | Passed |
| A7 | Authentication | 10 write requests without a session (entries create/edit/delete, review, vocabulary scan and approve, rules, lexicon, transcribe, manual upload) | 401 each, nothing written | 401 ×10; row counts unchanged | Passed |
| A8 | User roles | `/admin` as a visitor | Redirect to the login page | 307 → `/admin/login?next=%2Fadmin` | Passed |
| A9 | User roles | `/admin` with a session | 200 | 200 | Passed |
| A10 | User roles | Public pages without a session | 200 | 200 ×5 | Passed |
| A11 | Logout | Logout | Cookie cleared | Cookie cleared | Passed |
| A12 | Logout | Reuse a copy of the token taken before logout | 401 | **200**. Sessions are signed tokens with no server-side list, so a copied token stays valid until it expires. Logout clears only the browser's copy | **Needs Improvement** |
| L1–L10 (Phase 5) | Audio upload, transcription input | Outside URL, missing name, missing text, unknown source, valid provenance on an unknown id | Refused before any write; 404 on the unknown id | As expected | Passed |
| UP1 | Audio upload | Upload a new recording to storage | File stored, entry linked | Not executed: it writes to the production bucket, and the bucket currently accepts anonymous uploads (decision S1) | Not run |
| LY1 | Lyrics input | Create an entry with a transcription through the API | Saved with provenance | Not executed through the API (it would create a real entry). The same save is tested in DB1 inside a rolled-back transaction | Not run |
| T1–T10 | Automatic translation | See 12.3 | | | 8 Passed, 1 Needs Improvement |
| T3, T5 | Phrase matching | Stored phrases, one and two in one input | Whole-phrase match | Matched | Passed |
| T1 | Lexicon lookup | `abot` (archive word list) | "arrive" | "arrive", via WORD | Passed |
| V1–V6 | Vocabulary extraction | Webonary word, archive word, variants, affixes, repeats, riddle answers | Known words recognised; unknown words become candidates, never lexicon entries | As expected | Passed |
| D1–D5, DB3, DB6, DB11 | Duplicate detection | o/u spelling, affixes, Levenshtein ≥ 0.8; a form already in the lexicon; a second pending row with the same form | Hints only, no automatic merge; the existing form is refused with 409; the database rejects the second row (P2002) | As expected | Passed |
| DB4, DB5, DB7, R6, R7 | Vocabulary approval and rejection | Approve with a meaning; reject; approve with no meaning (API); approve an unknown id (API) | APPROVED with reviewer and audit entry; REJECTED with audit entry; 400; 404 | As expected; row unchanged after R6 | Passed |
| C1–C6 | Genre classification | All 22 verified entries | See 12.2 | 22/22 consistent | Passed |
| C8 | Theme classification | All 22 verified entries | Every theme carries its evidence | 22/22. **All 63 themes are supported by the entry itself being in the model's memory** (in-sample; the response discloses it) | Passed (see §3) |
| C7, L1–L4 (decision suite) | Location identification | 22 entries; place-name unit cases | Never guessed: recorded, named in the text, source, or "not identified" | 22/22; unit cases pass | Passed |
| C2, S1 | Classification scoring | 22 entries; unit cases | final = w·rule + (1−w)·ML | Exact for every row | Passed |
| C3, C10, S2–S3 | Abstention | Low score; one word (`abot`) | Unclassified, with the reason | BELOW_THRESHOLD / TOO_LITTLE_TEXT given | Passed |
| M1, N1–N3, eval rerun | Evaluation metrics | Unit cases; nested evaluation rerun | Correct formulas; same numbers on rerun | As expected; rerun identical | Passed |
| DB1–DB2 | Database saving | Entry with provenance, classification, review (rolled back) | Saved with relations | As expected | Passed |
| R1, R2, DB12 | Database retrieval | Entry list, one entry, entry with reviews, latest evaluation run | Same data as in the database | Identical | Passed |

**12.2 Machine learning**

| Test ID | Feature | Test input | Expected result | Actual result | Status |
|---|---|---|---|---|---|
| ML1 | Training and test data are independent | Nested leave-one-out with the model refit in every fold; term-LOO removes rule terms found only in the held-out entry | No entry is used to train the model that predicts it | True inside the cross-validation. **But no independent test set exists**: the 22 entries are the only labelled data, the active model was trained on all 22, and rule terms were partly written from them. C8 shows the same effect for themes | **Needs Improvement** |
| ML2 | No leakage | Riddle answers in the translation table; answer text in classifier input | Answers never reach the model or the output | Stripped (translation suite T8, Phase 4 fix) | Passed |
| ML3 | New recordings can be classified | New recordings | Classified with a score card | No new recordings or transcriptions have been supplied (Q3). Pipeline check only: Bible verse Mark 1:1, real Agusan Manobo text outside the archive and the training data, returns a full score card and abstains (top score 0.26 < 0.35); location "not identified" (C9) | **Not run** (pipeline check Passed) |
| C4 | Predictions come from the actual model | 22 entries; the same input through the active model run locally | Equal ML scores | 22/22; largest difference 0.0005 (the API rounds to 3 decimals) | Passed |
| C5 | Model is named | 22 entries | The response names the model version | `auto-20261126-141054`, 22/22 | Passed |
| C6 | Rule scores come from the actual rules | 22 entries; the rule engine run locally on the database rules | Equal rule scores | 22/22; largest difference 0.0000 | Passed |
| C2, C3 | Final score computed correctly | 22 entries | Arithmetic and decision rule hold | 22/22 | Passed |
| RP1 | Metrics are reproducible | `eval:nested --no-save` (database rules) against the run saved on 2026-12-04 | Same numbers | Results file and every prediction identical; only the timestamp differs | Passed |
| AT1 | Trainer parity | In-app trainer vs the scikit-learn notebook | Same IDF, probabilities, LOOCV | IDF diff 0; probability diff 1.5e-4; LOOCV equal (0.727 / 0.773 / 0.909) | Passed |

**12.3 Translation** (`test-api.txt` T1–T10; inputs read from the database)

| Test ID | Category | Test input | Expected result | Actual result | Status |
|---|---|---|---|---|---|
| T1 | Known word | `abot` (archive word list, one gloss) | "arrive" | "arrive", coverage 1 | Passed |
| T2 | Unknown word | `diyat` (most frequent pending form with no gloss anywhere) | Not presented as translated; listed | Output keeps "diyat"; 0 words translated; listed; quality NONE | Passed |
| T2b | Unknown word | Same | Nothing added to the queue or the lexicon | 406 → 406 pending | Passed |
| T3 | Known phrase | `bubungan si kanak pig ugpaan` (stored phrase) | Stored translation | "the mountains are my home", VERIFIED_PHRASE | Passed |
| T4 | Unknown phrase | `tu maintok pad angud` (4 words of an archive text; no stored phrase inside) | Word by word, not claimed as a phrase | "to small still / yet angud", 3/4 words, "angud" listed, PARTIAL | Passed |
| T5 | Multiple sentences | Two stored phrases joined by ". " | Both translated | Both matched | Passed |
| T6 | Context-dependent word | `tu katribuhan 18 century`: `katribuhan` has 3 stored glosses | Sense chosen by context, or the alternatives shown | Always the first stored gloss ("tribe"); the other senses are not shown and the word is not flagged | **Needs Improvement** |
| T7 | Incomplete translation | `abot diyat` | Labelled partial; missing word listed | Coverage 0.5, PARTIAL, "diyat" listed | Passed |
| T8 | Manobo → Bisaya (Cebuano) | Phrase of T3 | Stored Bisaya side | "ang bukid maoy akong gipuy-an" | Passed |
| T9 | English → Manobo | English side of T3 | Stored Manobo side | Matched | Passed |
| T10 | Empty input | "" | 400 | 400 | Passed |

Limit of these tests: only stored translations are checked. Whether a stored translation is *correct* Manobo needs a speaker. The tests can also not judge the word-by-word output of T4 ("to small still / yet angud") as an English sentence. It is a gloss, and the system labels it PARTIAL.

**12.4 Database** (`test-database.txt`; every test inside a rolled-back transaction)

| Test ID | Feature | Expected result | Actual result | Status |
|---|---|---|---|---|
| DB1 | New entry saved with transcription provenance | Saved and read back | As expected | Passed |
| DB2 | Related records (classification, review) linked; deleting an entry cascades | Linked; cascade works | As expected | Passed |
| DB3 | Duplicate word in the review queue | A second insert of the same normalised form is skipped | 0 rows added; still 1 | Passed |
| DB4–DB5 | Admin approval | APPROVED, reviewer, audit entry; second approval 409; approval without a meaning refused | As expected | Passed |
| DB6 | Duplicate vocabulary | A form already in the lexicon is refused with 409 | As expected | Passed |
| DB7 | Rejection | REJECTED, reviewer, audit entry | As expected | Passed |
| DB8 | Source references preserved | Import keeps source id, citation, page and licence | As expected | Passed |
| DB9 | Evaluation run with its results | Saved and read through the relation | As expected | Passed |
| DB10 | Audit log | Before/after snapshots stored | As expected | Passed |
| DB11 | Duplicate prevention at database level | Unique index refuses a second row (P2002) | As expected | Passed |
| DB12 | Existing records retrieved | Entry with reviews; latest evaluation run | As expected | Passed |
| DB13 | Nothing left behind | All counts unchanged | Unchanged | Passed |
| Z1 (API) | No writes from the API tests | Counts unchanged | Unchanged | Passed |

## 3. Findings

1. **Theme evidence is in-sample for every archive entry (C8).** All 63 themes reported for the 22 entries are supported by the entry itself being in the similar-entries memory. The response flags this (`fromThisEntry`), but theme results on archive entries are not evidence that themes generalise. Chapter 4 must say so.
2. **Logout does not end a session server-side (A12).** A copied token works until it expires. This matters only if a token is stolen. A fix needs a session table or a token version (a schema change), so it is listed as decision P7-1, not made.
3. **Context-dependent words (T6).** The translator always uses the first stored gloss. A small change would show the other stored senses next to the word. It is not made in this phase because it changes the translation output; decision P7-2.
4. **Unreliable database connection from the test PC** (`db-connectivity.txt`). About 1 in 12 new connections to one pooler address time out after 21 s. Raw queries on an open connection are fast (SELECT 1 in 90 ms; all 7,825 Bible verses in 0.8 s). This is a network fault, but it exposed defects 5 and 6. The test scripts retry reads and log every retry.
5. **Defect fixed: translation hung after a database failure** (`server-log-translate-hang.txt`). The translation API answered in 18–70 ms, then a connect timeout occurred. After that, every translation request waited until the client gave up (150 s and 300 s) and sent no query. The server was idle (0 CPU seconds in 10 s). The most likely cause: a query on a dead connection never settled, and the cached in-flight lexicon load made every later request wait on it. **Fix:** connection and query timeouts in `lib/database/prisma.ts` (open or borrow a connection: 30 s; one query: 120 s; TCP keep-alive), so a hung query fails and the existing fallbacks take over. After the fix, the full API suite passed, with connect timeouts still occurring and being retried. The fault depends on the network and could not be triggered on demand, so the cause is likely, not proven.
6. **Defect fixed: no error page.** When a page's server data load failed, the visitor got a raw crash screen. This was seen on Admin when the database timed out. New `app/error.tsx`: "This page could not be loaded… No changes were made", with a Try again button. The error itself is logged, not shown. Not triggered on demand (it needs a database failure); verified only by type-checking.
7. **`eval:nested` silently uses the bundled JSON rules if the database read fails.** Three reruns did so. They still produced identical numbers, so the JSON copy matches the database rules. The run records which rule base it used (`ruleBase` in the snapshot), and only the run with `ruleBase: database` is reported as the reproducibility check.
8. `scripts/evaluation/seed-dataset.json` (an untracked fixture that `test:unit` regenerates on every run) now caches rule scores over 8 genres instead of 4. The texts and labels are unchanged. The older copy was written by earlier code.

## 4. Not run, and why

| Item | Reason | What would be needed |
|---|---|---|
| Audio upload to storage (UP1) | Writes to the production bucket; the bucket accepts anonymous uploads (S1) | Approval to upload and then delete one test file, or a separate test bucket |
| New recordings (ML3) | None supplied | New recordings with expert-labelled transcriptions (Q3) |
| Entry create/edit/delete through the API (LY1) | Would create a real entry | Approval to create and delete one clearly marked test entry |
| Vocabulary approval through the API, success path | Would add a lexicon row | Covered in rolled-back DB4; an API run needs a real meaning from a speaker |
| `npm test` (`tests/integration.test.ts`) | Writes to production | Superseded by `test:database` |
| Speech recognition on Manobo audio | No model exists for Agusan Manobo (Phase 5); R5 confirms the API says so | Decision Q6 |

## 5. Screenshots (`evidence/phase7/`)

- `ui-login.png`: a visitor opening `/admin` lands on the login page.
- `ui-translator-phrase.png`: stored phrase from T3, translated as a verified phrase, with the matched pair and its source.
- `ui-admin-vocabulary.png`: lexicon dashboard (198 distinct forms, 406 waiting for review) and the review queue.
- `ui-admin-evaluation.png`: evaluation history with run ID, averaging definitions and the metrics chart.
- Classification report: `../phase6/ui-report-*.png`. Phone layout: `../phase6/after/`.

## 6. Code changed in this phase

- `scripts/evaluation/test-database.ts`, `scripts/evaluation/test-api.ts` (new); npm scripts `test:database` and `test:api`.
- `lib/lexicon/vocabularyStore.ts`, `lib/audit/auditLog.ts`: accept an optional transaction client so the tests can roll back. Behaviour without one is unchanged.
- `lib/database/prisma.ts`: connection and query timeouts (finding 5).
- `app/error.tsx` (new): error page (finding 6).
- Phase 6 follow-ups found by the phone-width check: Evaluation History card overflow; Review Queue, Trained Model and Dataset labels; the Locations "Remove" contrast (see `06-phase6-progress.md` §2).

No schema change. No database records were added, changed or deleted. Nothing has been committed to git.

## 7. Decisions needed

- **P7-1.** End sessions on logout server-side (needs a small additive migration: a token version or session table).
- **P7-2.** Show all stored senses of a word with more than one gloss in the translator, rather than the first.
- **P7-3.** Approve one marked test entry and one test upload, to run LY1 and UP1 end-to-end and then delete them.
- Still open: S1, S2, Q6, Q7 (Phase 5); U1 (Phase 6); D1–D5 (Phase 3); Q1, Q3, Q4.
