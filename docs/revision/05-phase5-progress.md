# Phase 5 progress: audio, transcription and speech recognition

Date: 2026-12-04. Scope: panel priority 4 (audio → transcription, or manual fallback → classify/translate).

**Summary**
- No speech recogniser for Agusan Manobo exists that could be verified, so the system does **not** claim automatic transcription.
- Manual transcription is now the supported path, and it is better supported:
  - a player built for transcribing by ear;
  - provenance recorded for every transcription;
  - a local recording player on the Classification page.
- An optional, switched-off adapter and an evaluation script mean a candidate recogniser can be measured on the archive's own recordings before anyone relies on it.

**Changes to data**
- One schema migration, which only adds nullable columns.
- No records were added, edited or deleted.
- Every test that touched the live system either was refused before any write or was read-only.
- Nothing has been committed to git.

## 1. Status

| # | Item | Status | Evidence (in `evidence/phase5/`) |
|---|------|--------|----------|
| 1 | Migration `20261204_revision_phase5`: `LiteratureEntry.transcriptionSource`, `transcribedBy`, `transcribedAt`, `transcriptionNotes`, all nullable. Existing rows are untouched | Applied and verified | `migration-verification.txt` (4 nullable columns; 22 entries, 0 with a source set) |
| 2 | Transcription provenance. Four sources: from the source document · typed while listening to the recording · machine draft reviewed by a person · **machine draft, not reviewed**. A name is required for the two "a person listened" sources. A source without a transcription, an unknown source or a bad date is refused | Verified | `transcription-tests.txt` P1–P2; `live-api-checks.txt` L6–L9; `ui-checks.txt` E5, E7 |
| 3 | An unreviewed machine draft cannot be verified. The review API returns 409 for "confirm" or "correct"; "uncertain" stays allowed. Such a draft therefore can never become verified training or evaluation data | Rule unit-tested. The route calls it before any write. **Not run end-to-end** (§4) | `transcription-tests.txt` P3; `app/api/review/route.ts:115-117` |
| 4 | Transcription player in the entry editor: 3-second skips, speed 0.5× / 0.75× / 1×, position slider, and shortcuts that work while typing (Alt+K play/pause, Alt+J back, Alt+L forward) | Verified (browser, real recording) | `ui-checks.txt` E1–E3: 0.5× played 2.01 s of audio in 4 s; Alt+J jumped from 2.52 s to 0 s; `ui-entry-editor-player.png` |
| 5 | Provenance block in the entry editor. "Machine draft, not reviewed" can only be set by the system. The "I listened to the whole recording and corrected this draft" box appears only for such a draft and turns it into "reviewed". Save errors show the server's reason | Verified, without saving | E5–E7; `ui-entry-editor-provenance.png` |
| 6 | Speech-recognition adapter (`lib/transcription/asr.ts`, `GET/POST /api/ml/transcribe`). It is **off** unless `ASR_URL` is set. It accepts only recordings from this project's audio bucket over https. Its output is stored as a draft only. Without a service, the editor shows why (E4) | Verified with no service configured. Adapter unit-tested with a mocked service | `live-api-checks.txt` L1–L5; `transcription-tests.txt` A1–A3 |
| 7 | WER/CER (`lib/transcription/wer.ts`). Levenshtein alignment with substitution/deletion/insertion counts and pooled rates (total errors ÷ total reference words). The text is normalised the same way as the rest of the system, and editorial "Answer: …" text is removed from the reference | Verified on hand-computed cases | `transcription-tests.txt` W1–W6 |
| 8 | ASR evaluation script (`npm run eval:asr`). The set is every entry with a recording and a human transcription: **21 recordings, 1,086 reference words, 958 s (≈16 min, durations as stored in the entries)**, 4 folk songs and 17 oral-literature items. It writes nothing to the database | Set listed. The pipeline ran against a **mock** service | `asr-eval-set.txt`; `asr-eval-plumbing-SYNTHETIC.txt` (labelled: the rates in it are meaningless) |
| 9 | Classification page, custom text: an optional recording picker. The file plays from a local object URL, is **not uploaded**, and the page says so. The player sits next to the Manobo text box | Verified (no storage request after choosing the file) | `ui-checks.txt` C1–C3; `ui-classification-local-recording.png` |
| 10 | Automatic transcription of Agusan Manobo | **Not available. Not claimed.** See §2 | — |

Unit tests: `npm run test:transcription` passes 12 of 12. `tsc --noEmit` and `next lint` are clean.

## 2. Speech recognition for Agusan Manobo: what was checked

Source: Meta MMS language-coverage table, checked 2026-12-04 (https://dl.fbaipublicfiles.com/mms/misc/language_coverage_mms.html).
- **Agusan Manobo (msm)** is listed for **language identification only**. There is no speech-recognition (ASR) or text-to-speech model for it.
- Related Manobo varieties *with* MMS ASR: Western Bukidnon Manobo (mbb) and Matigsalug Manobo (mbt).
- Other Manobo varieties seen in the table (mbd, mbi, mbs, mta, atd) are listed for identification only.
- Not every part of the page was read, so this list of related varieties may be incomplete.

Consequences for the system and the manuscript:
- The manuscript must not say that the system transcribes Manobo speech.
- An mbb/mbt model used on Agusan Manobo is a cross-variety model. Its error rate is unknown until it is measured on these 21 recordings with `npm run eval:asr`. That needs a Python/GPU environment such as Colab to host the model; this machine has none. This is decision Q6 below.
- Even a good WER would only justify **drafts**: the system already forces a person to review any draft before verification.

## 3. Findings recorded, not changed

**Storage security (needs approval: S1).** The Supabase `audio` bucket is public, and its policy "Anyone can upload audio" allows INSERT for the `public` role. Anyone holding the site's public (anon) key can therefore upload files, of any type and size: the bucket has no `file_size_limit` and no `allowed_mime_types`. The 10 MB limit exists only in the browser (`EntryForm`). The proposed fix is in §4, S1. It needs a service-role key, which is not in `.env`.

**Unreferenced files.** The bucket holds 63 objects (74,396,531 bytes), but only 21 are referenced by entries. The other 42 are probably earlier uploads from edits or abandoned forms. **Nothing was deleted.** Deleting them is destructive and needs approval (S2), after checking that none is an original recording kept nowhere else.

**Provenance of existing transcriptions.** All 22 entries have `transcriptionSource` = not recorded. It was left empty on purpose: how each was produced (from a document, or typed from the recording) is a fact only the researchers know (Q7).

**Evaluation caveat for any future WER.** The reference is the archive's own transcription. Spelling variation (e.g. o/u, as in *wuhig/wohig*) counts as an error, so WER overstates errors. Report CER alongside it, and note the set's size: 21 recordings from two collections.

## 4. Decisions needed

- **S1. Tighten the audio bucket.**
  1. Set `allowed_mime_types` to `audio/*` and a `file_size_limit` of 10 MB to match the form.
  2. Move uploads to a server route that checks the admin session and uses a service-role key.
  3. Then remove the public INSERT policy.

  Step 1 is a configuration change. Steps 2 and 3 need `SUPABASE_SERVICE_ROLE_KEY` added to the environment (locally and on the host) and change how uploads work. No existing file is affected.
- **S2.** Whether to review and remove the 42 unreferenced files. I will only list them for review; nothing is deleted without approval.
- **Q6.** Whether to evaluate an MMS related-variety model (mbb and/or mbt) on the 21 recordings. This needs a Colab notebook hosting the model behind the `/transcribe` contract, or one that writes hypotheses for `eval:asr` to score. If it is not done, the manuscript reports ASR as "not available; manual transcription with provenance".
- **Q7.** The source of the 22 existing transcriptions: probably "from the source document" for the published collection and "typed from the recording" for the recorded items, but this must be confirmed by the researchers. It can then be set in the editor or by one audited script.
- Still open from earlier phases: D1–D5 (Phase 3), Q1 (treating Bisaya as Cebuano) and Q4 (licensed lexicon sources) from Phase 4.

## 5. Not run end-to-end, and why

- **Review → 409 for a machine draft.** No entry has that source. Creating a test entry would write to the production database, which the dev server shares. The rule is unit-tested (P3), and the route applies it right after loading the entry, before any write. It can be run end-to-end against a test entry if you approve creating and deleting one.
- **`POST /api/ml/transcribe` with a service configured.** A success writes an audit-log entry, and a mock service would put a fake entry into the real audit trail. Covered instead by unit tests A2/A3 and by `eval:asr` calling a mock over HTTP (21 requests logged).

## 6. How to re-run

```
npm run test:transcription                 # 12 unit tests, no DB/network
npm run eval:asr -- --list                 # the evaluation set (read-only)
ASR_URL=… ASR_MODEL_NAME=… npm run eval:asr  # score a real service; report → evidence/phase5/asr-eval-<model>.txt
```
UI and live checks: `ui-checks.txt` and `live-api-checks.txt` record the exact requests and the results.
