# Chapter 4 figures (live site, 7 December 2026)

Captured from https://manobolit-archive.vercel.app after the revised system was deployed (commit c6ea628). Public pages were captured without a login; the administrator pages (Figures 14, 16, 18a) with a one-hour administrator session that was discarded afterwards. Nothing was saved: every write request was blocked during capture except translate and classify, which do not save anything. The fixed music bar at the bottom of the screen was hidden so that it does not cover the content.

| File | Chapter 4 figure | Change | Content |
|---|---|---|---|
| fig14-admin-panel.png | Figure 14, Admin Panel | 4.2 | Admin Panel with the tab bar, filter cards, and entry list. The tab bar scrolls sideways, so only the first five tabs are visible; the other tabs listed in Change 4.2 are reached by scrolling the bar |
| fig15-entry.png | Figure 15, Entry Page | 4.3 | Kahayag (Light) after it was saved again on 7 December 2026: the system did not assign a genre (highest final score, Riddle, below 35%) and shows the rule and model scores; the genre confirmed by the reviewer (Riddle) is shown separately |
| fig16-new-entry-suggestions.png | Figure 16 (part 1) | 4.4 | New Entry form, Content tab: an archive phrase typed in, with the English and Bisaya suggestions and their coverage; nothing was saved |
| fig16-transcription-player.png | Figure 16 (part 2) | 4.4 | Edit form of Kahayag (Light), Content tab: transcription player, speech-recognition note, and transcription provenance fields |
| fig17a-classification-summary.png | Figure 17a (part 1) | 4.5 | Batong (Beans), classified as Riddle: summary tab with rule score 93.0%, ML score 42.6%, final 67.8% |
| fig17a-classification-evidence.png | Figure 17a (part 2) | 4.5 | Same entry: score card per genre, formula, highlighted rule terms, location basis, theme evidence |
| fig17a-abstention-example.png | Optional, for item 14 | 4.5 | Anino (Shadow): Unclassified, best final score 33.1% below the 35% threshold, with the reason |
| fig18-translator.png | Figure 18, Manobo Translator | 4.6 | Phrase from the archive translated as a verified phrase, 5/5 words, with Webonary validation |
| fig18a-vocabulary-review.png | Figure 18a | 4.7 | Lexicon dashboard (1) and vocabulary review queue (2): 198 forms, 266 rows, 0 approved, 406 waiting. Number the parts on the image |
| fig20-dashboard.png | Figure 20, Analytics Dashboard | 4.8 | In-sample label, "Model features (not words)", and the stricter estimate |

## Labelled copies (used in the revised manuscript)

Copies of the screenshots above with red numbered labels at the parts that the Chapter 4 text cites as (1), (2), … The unlabelled files are kept because Figures 9 and 10 of Chapter 3 reuse them. In fig15-entry-labelled.png, 22 px were added at the top so that label 1 can sit beside "Back to Explorer", which the capture cuts at the top edge.

| File | Labels |
|---|---|
| fig14-admin-panel-labelled.png | (1) tabs, (2) filter cards, (3) search, (4) view / edit / delete, (5) New Entry, (6) Log Out |
| fig15-entry-labelled.png | (1) Back to Explorer, (2) titles, (3) audio player, (4) transcription, (5) recording details, (6) archive classification, (7) classification analysis |
| fig18-translator-labelled.png | (1) source language, (2) swap, (3) target language, (4) input, (5) translation, (6) Verified Literary Vocabulary |
| fig18a-vocabulary-review-labelled.png | (1) lexicon dashboard, (2) vocabulary review queue |
| fig20-dashboard-labelled.png | (1) CSV export, (2) total entries, (3) most common genre, (4) most frequent theme |

## Redrawn diagrams (Chapters 1 and 3)

Drawn with Pillow in the style of the defended figures (Bookman Old Style, black on white).

| File | Figure | Change | Content |
|---|---|---|---|
| fig01-ipo.png | Figure 1, IPO Model | 1.6 | Defended Input column unchanged; Process adds the score card, vocabulary review, manual transcription and the evaluation of the engine; Output adds score cards, the reviewed lexicon, recordings with transcriptions and saved evaluation records |
| fig04-process.png | Figure 4, Processing Sequence | 3.16 | The nine steps, Formulas 1–12, the decision F ≥ 0.35 with at least 3 words, the location step, and saving with the score card in both branches |
| fig05-erd.png | Figure 5, ERD | 3.17 | 17 of the 20 tables of prisma/schema.prisma (MLTrainingJob, ClassifierSnapshot and SystemManual not shown), selected columns. Solid lines: foreign keys; dashed line: RuleTerm.ruleId, kept by the program |

Note on Figure 15: the entry was saved again on 7 December 2026 with its stored values unchanged, so that its classification is produced by the current engine with a score card. Its two earlier classification rows (from colab-20261123-013323 and an earlier Gemini version) were replaced; they are backed up in docs/revision/backups/Kahayag-cmvnxgp23000lawurh0cascmz-pre-resave-20261207.json.
