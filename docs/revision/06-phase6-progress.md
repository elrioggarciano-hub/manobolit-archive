# Phase 6 progress: user interface

Date: 2026-12-04. Scope: the panel's Part 9 and the Phase 6 frontend tasks:
- **§9.1**: required pages.
- **§9.2**: Classification Results interface, built from cards, tabs, tables and charts.
- **§9.3**: UI/UX requirements: responsive layout, contrast, labels, loading/empty/error states and status indicators.
- **§7.4**: evaluation visualisation and naming the averaging method.

**Changes to data**
- No schema changes. No records were added, edited or deleted.
- All browser checks were read-only: every write request was blocked by the test script, and none was attempted.
- Nothing has been committed to git.

## 1. Status

| # | Item | Status | Evidence (in `evidence/phase6/`) |
|---|------|--------|----------|
| 1 | **Classification report** (`components/ClassificationReport.tsx`), full width under the classifier, with four tabs. **Summary**: predicted genre or "Not classified", abstention status and reason, rule-based / ML / final combined score of the top genre, model and rule profile, themes, location with its basis, and a stacked bar chart of the final score per genre (rule part + ML part, threshold line). **Score card & evidence**: formula table, highlighted rule terms in the text, location evidence, theme evidence. **Words & translation**: lexicon words found and not found, coverage, English and Bisaya (Cebuano) with their origin. **Recording**: the original recording with a transcription player and how the transcription was made, or the local recording for custom text | Verified (browser) | `ui-checks.txt` R1–R13; `ui-report-summary.png`, `ui-report-evidence.png`, `ui-report-words.png`, `ui-report-recording.png` |
| 2 | Layout fix. Before, the whole score card, highlighted text, location and theme evidence sat in the narrow third column of the diagram. At 1400 px width that column grew to about 1,500 px tall, while the two columns beside it stayed mostly empty. That column now holds only the headline result and a "Full report" button | Verified | R5; before: `before/cls-before-*.png` |
| 3 | Location headline shows the **basis** ("Recorded with the entry (not predicted)", "Named in the text", …) instead of a percentage. Before, a location copied from the entry's metadata was shown as "95% high score" | Verified | R4 |
| 4 | Abstention wording. Old: "Classified as **Unclassified** according to the folkloric taxonomies…". Now: "No genre was assigned: no score reached the minimum, so the entry goes to a human reviewer. Highest score: …". An empty "Textual evidence" card now says so | Verified | R10 |
| 5 | A failed classification request no longer leaves the previous entry's result on screen (the result is cleared when a new request starts). Editing the text after classifying removes the report, so a stale report is never shown | Verified (R14); the failure path is covered by reading the code | R14 |
| 6 | Model description corrected: the page said "Multinomial Naive Bayes, **LinearSVC**, TF-IDF", but no LinearSVC exists anywhere in the code or the notebook. The production model is TF-IDF + Logistic Regression (`notebooks/…Trainer.ipynb`, `lib/classification/genreTrainer.ts`, `trainedModel.ts`). Fixed in English and Filipino; the Bisaya and Manobo strings name no algorithm | Verified | R16 |
| 7 | Defense-mode benchmark (`?defense=1`). Its numbers are computed live (not hard-coded). It now states that it is leave-one-out on the same 22 entries the rule terms were partly written from, uses the in-app models, is not an independent test, and points to Evaluation History | Verified | R15 |
| 8 | Evaluation History. Each run shows its ID and model version (§7.5). The averaging methods are defined (macro = unweighted mean over genres; weighted = by genre size). A bar chart shows the stored accuracy and macro F1 of every system in the run (values as saved, not recomputed) | Implemented; visible in the audit screenshots | `after/after-m_admin_8.png`, `after/after-m_evaluation-history-fixed.png` (390 px) |
| 9 | Admin › Archive Entries. A filter "🎙 With a recording (21)", and a status line per entry: review status, recording and its length, and how the transcription was made | Verified: 22 → 21 entries, all with a recording | R17–R18; `ui-admin-entries-status.png` |
| 10 | Contrast fixes (WCAG AA), plus a 390 px clipping fix in four admin components (Evaluation History, Review Queue, Trained Model, Dataset). Footer text on every page (#64748b → #94a3b8 on #18181b: 3.7 → 6.9:1). Genre names drawn in their raw colour on light backgrounds: new `genreInk()` mixes the genre colour with the theme's text colour, so it reads on both themes. Status colours in Dataset & Taxonomies and Training Corpus. Grey 9 px labels on the dark Classification and Translator panels (#71717a → #a1a1aa; 9–9.5 px → 10.5 px). Gold "Folk Songs Documented" on the About page | Measured | §2 |
| 11 | Accessible names. Header search (both layouts), home and Explorer search, admin entry search, lexicon and vocabulary search and sort, Translator language selects and input, Classification selects, manual title and version. Explorer icon-only buttons (clear search, previous/next page). Report tabs use `role=tab`/`tabpanel` with `aria-selected`; charts are `figure`s with an `aria-label` and a caption carrying the exact values | Measured | §2 |

## 2. UI audit before and after

The audit is automated and read-only (`ui-audit6.js` in the session scratchpad; the results are in `before/` and `after/`). It checks every public page and every admin tab at 1400 px and 390 px (phone) width, and counts:
- horizontal overflow;
- buttons and links without an accessible name;
- form fields without a label;
- text below the WCAG AA contrast ratio (4.5:1; 3:1 for large text);
- text smaller than 11 px.

Each cell reads: contrast failures / text elements checked · unlabelled form fields. Horizontal page overflow was 0 px on every page, before and after. Buttons and links without a name: 2 before (Explorer, both widths), 0 after.

| Page | 1400 px before | 1400 px after | 390 px before | 390 px after |
|---|---|---|---|---|
| `/` (home) | 7/62 · 1 | 1/62 · 0 | 7/55 · 1 | 1/55 · 0 |
| `/dashboard` | 6/96 · 1 | 0/96 · 0 | 6/89 · 0 | 5/95 · 0 |
| `/explore` | 0/80 · 2 | 0/80 · 0 | 0/44 · 1 | 0/44 · 0 |
| `/archive/[id]` | 6/65 · 1 | 0/64 · 0 | 6/58 · 0 | 3/61 · 0 |
| `/classification` | 15/96 · 3 | 0/94 · 0 | 15/89 · 2 | 0/87 · 0 |
| `/translator` | 11/168 · 4 | 0/168 · 0 | 11/161 · 3 | 0/37 · 0 |
| `/about` | 10/61 · 1 | 2/61 · 0 | 10/54 · 0 | 2/54 · 0 |
| `/manual` | 11/78 · 1 | 1/78 · 0 | 11/71 · 0 | 1/71 · 0 |
| Admin › Archive Entries | 50/240 · 2 | 0/307 · 0 | 50/233 · 1 | 0/300 · 0 |
| Admin › Review Queue | (not comparable) | 0/74 · 0 | 14/67 · 0 | 0/67 · 0 |
| Admin › Trained Model | (not comparable) | 0/75 · 0 | 6/68 · 0 | 0/68 · 0 |
| Admin › Dataset & Taxonomies | (not comparable) | 3/188 · 0 † | 20/181 · 1 | 3/181 · 0 † |
| Admin › Classification Rules | (not comparable) | 0/545 · 0 | 6/119 · 0 | 0/538 · 0 |
| Admin › Training Corpus | (not comparable) | 0/201 · 0 | 30/194 · 0 | 0/194 · 0 |
| Admin › Lexicon & Dictionary | (not comparable) | 0/484 · 0 | 66/477 · 1 | 0/477 · 0 |
| Admin › Vocabulary Review | (not comparable) | 0/262 · 0 | 6/255 · 2 | 0/255 · 0 |
| Admin › Evaluation History | (not comparable) | 0/667 · 0 | 6/492 · 0 | 0/660 · 0 |
| Admin › Audit Log | (not comparable) | 0/87 · 0 | 6/80 · 0 | 0/80 · 0 |
| Admin › User Manual & PDF | (not comparable) | 0/78 · 0 | 7/59 · 2 | 0/71 · 0 |

What the remaining failures are (from `after/after-audit.json`):
- **Home, 1 failure**: the "Wikimedia Commons" photo credit, white text on the photo. The audit cannot see the photo, so it compares against the white page background.
- **About, 2 failures**: "Ancestral Domain" and "AGUSAN DEL SUR" over the hero photo. Same cause.
- **Dashboard (390 px), 5 failures; Archive entry (390 px), 3 failures**: the map's marker-cluster numbers and the Leaflet/OpenStreetMap attribution. These come from the third-party map library.
- **Manual, 1 failure**: a decorative dash. It is now marked `aria-hidden` (fixed after the audit run).
- **† Dataset & Taxonomies, 3 failures**: the red "Remove" buttons in the Locations list (#ef4444 on white, 3.76:1). Fixed after the audit run with the same colour mix as the other delete buttons. Computed ratio: 7.4:1 on white and 8.1:1 on the dark theme.

**Clipping check at 390 px** (`after/clip-check-390.txt`). This was added after the audit because the audit measures only page-level overflow. A phone screenshot then showed the Evaluation History card cut off on the right: the card was 816 px wide inside a 390 px screen. The cause was the metrics table widening its grid column. The script lists every element that runs past the screen edge outside a scrolling container. Before the fixes, 7 items in 3 admin tabs ran past the edge: Review Queue filter buttons, the Trained Model heading and notebook path, and the Dataset framework labels. After the fixes the count is 0 on every page and admin tab. Wide tables now scroll inside their card (`after/after-m_evaluation-history-fixed.png`).

Text below 11 px is still present. Most of it is the 10–10.5 px labels on the Classification report and the admin badges. It is counted, not failed, because WCAG sets no minimum font size.

Limits of the measurement:
- Text over photos or gradients cannot be measured this way. The About page hero ("Ancestral Domain" over the river photo) is therefore reported as a failure but is readable: white text on a dark gradient.
- In the "before" run at 1400 px the admin tabs did not switch (the audit clicked before hydration), so only the 390 px admin rows are comparable. The "after" run waits until the tab is active.

## 3. §9.1 required pages

| Page | Where | Status |
|---|---|---|
| Dashboard | `/dashboard` (archive statistics); lexicon dashboard under Admin › Vocabulary Review | Exists |
| Audio Upload | Admin › New / Edit entry: upload, transcription player, provenance (Phase 5) | Exists |
| Lyrics Management | Admin › Archive Entries and the entry editor | Exists; status line added |
| Classification Results | `/classification` with the tabbed report | **Rebuilt (this phase)** |
| Translation Results | `/translator` (coverage, quality, untranslated words) | Exists (Phases 2, 4) |
| Manobo Lexicon | Admin › Lexicon & Dictionary | Exists |
| Vocabulary Review | Admin › Vocabulary Review | Exists (Phase 2) |
| Genre Management / Theme Management | Admin › Dataset & Taxonomies, Classification Rules, Keyword Repository | Exist |
| Evaluation Dashboard | Admin › Evaluation History | Exists; chart and averaging definitions added |
| Recording History | Admin › Archive Entries, "With a recording" filter and status line; changes are in Admin › Audit Log | **Partial**: there is no history of earlier uploads, because the system keeps one recording per entry |
| Source and Reference Management | — | **Not implemented.** Sources are free text on entries; lexicon sources are captured by the import pipeline. A managed source list needs a new table (decision U1) |
| User Management | — | **Not applicable.** The system has one administrator by design. §9.1 says to implement "only pages appropriate to the existing user roles" |
| System Settings | — | **Not a page.** Settings are environment variables and the decision configuration, which awaits D1. A settings page that edits the weight or threshold would let them be changed without an evaluation run, so it is not proposed |

## 4. Findings recorded, not changed

- **Every archive text is also a translation-table phrase pair.** All 22 entries' Manobo texts are rows of `ParallelTranslation` (source reference = entry title; checked 2026-12-04). Any translation of an archive text therefore matches its own stored translation as one phrase, with 100% coverage. The report now says so when the whole text matches one pair. **For the manuscript: translation coverage measured on archive texts is not evidence of lexicon coverage.**
- The About page states "17" oral-literature pieces and "05" folk songs as fixed text. They agree with the database today (22 entries), but they will not update.
- The Classification page waits at least 1.4 s per run so its progress animation plays. This is harmless, but it is a deliberate delay (§9.3 asks to avoid excessive animation).
- `next lint` still reports the existing `<img>` warnings (About, Archive home, Manual); they are unrelated to this phase.

## 5. Decisions needed

- **U1.** Whether to add Source and Reference Management. This needs a `Source` table (additive migration) linked from entries, lexicon imports and rule terms. The Phase 4 importer already requires a source id and citation.
- Still open: S1, S2, Q6, Q7 (Phase 5); D1–D5 (Phase 3); Q1 and Q4 (Phase 4).
