# Chapter 4 figures (live site, 7 December 2026)

Captured from https://manobolit-archive.vercel.app after the revised system was deployed (commit c6ea628). Public pages were captured without a login; the administrator pages (Figures 14, 16, 18a) with a one-hour administrator session that was discarded afterwards. Nothing was saved: every write request was blocked during capture except translate and classify, which do not save anything. The fixed music bar at the bottom of the screen was hidden so that it does not cover the content.

| File | Chapter 4 figure | Change | Content |
|---|---|---|---|
| fig14-admin-panel.png | Figure 14, Admin Panel | 4.2 | Admin Panel with the tab bar, filter cards, and entry list. The tab bar scrolls sideways, so only the first five tabs are visible; the other tabs listed in Change 4.2 are reached by scrolling the bar |
| fig15-entry.png | Figure 15, Entry Page | 4.3 | Kahayag (Light): classification analysis with final score |
| fig16-new-entry-suggestions.png | Figure 16 (part 1) | 4.4 | New Entry form, Content tab: an archive phrase typed in, with the English and Bisaya suggestions and their coverage; nothing was saved |
| fig16-transcription-player.png | Figure 16 (part 2) | 4.4 | Edit form of Kahayag (Light), Content tab: transcription player, speech-recognition note, and transcription provenance fields |
| fig17a-classification-summary.png | Figure 17a (part 1) | 4.5 | Batong (Beans), classified as Riddle: summary tab with rule score 93.0%, ML score 42.6%, final 67.8% |
| fig17a-classification-evidence.png | Figure 17a (part 2) | 4.5 | Same entry: score card per genre, formula, highlighted rule terms, location basis, theme evidence |
| fig17a-abstention-example.png | Optional, for item 14 | 4.5 | Anino (Shadow): Unclassified, best final score 33.1% below the 35% threshold, with the reason |
| fig18-translator.png | Figure 18, Manobo Translator | 4.6 | Phrase from the archive translated as a verified phrase, 5/5 words, with Webonary validation |
| fig18a-vocabulary-review.png | Figure 18a | 4.7 | Lexicon dashboard (1) and vocabulary review queue (2): 198 forms, 266 rows, 0 approved, 406 waiting. Number the parts on the image |
| fig20-dashboard.png | Figure 20, Analytics Dashboard | 4.8 | In-sample label, "Model features (not words)", and the stricter estimate |

Note on Figure 15: the classification shown with Kahayag was saved before the revision, by the earlier model (colab-20261123-013323), so the entry page shows only its final score. The rule and model scores appear on an entry page after the entry is saved again by the administrator.
