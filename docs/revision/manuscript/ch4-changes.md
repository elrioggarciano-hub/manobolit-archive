# Chapter 4 (Results and Discussion): Revision Changes

Base document: Manuscript_Chapter_1-5_Final nagud.pdf (30 November 2026), the version defended on 1 December 2026. Page numbers are the printed page numbers of that PDF. Revision date: 6 December 2026.

## How to use this document

Each change gives its location, the current text (shortened), the revised text to paste into your Word file, and the minutes item it answers. Text marked **[TO VERIFY: …]** needs a decision or data from the proponents; all marks are listed at the end.

The community validation (Tables 3 to 6 and 10, and their discussions) is not changed. Those are the ratings and words of the IP leaders and the validator, and only the proponents can report them. The changes concern the description of the revised system and the results that the system itself produced.

**Screenshots.** The revised system was deployed to manobolit-archive.vercel.app on December 7, 2026. All the figures named in this document were captured from the deployed system and are in the figures folder next to this document (see figures/README.md).

**Table numbers.** New tables are numbered 9a to 9e and 11, so that the existing Tables 1 to 10 keep their numbers. Renumber all tables in order if your format requires it.

## Minutes items answered in this chapter

| Minutes item | Where in Chapter 4 |
|---|---|
| 1. Separate test set; classification of a new entry | Changes 4.11, 4.14 |
| 2. Rule score, model score and final decision for every result | Changes 4.3, 4.5, 4.10 |
| 3. Keyword list per genre; highlighting | Change 4.5 |
| 4. Criteria and evidence for theme, genre and location | Changes 4.5, 4.11 |
| 5. Lexicon coverage; recomputed confidence; words with no equivalent | Changes 4.6, 4.12 |
| 6. Automatic translation while typing | Change 4.6 |
| 7–11. Vocabulary expansion, detection, duplicates, admin queue, dashboard | Changes 4.7, 4.12 |
| 12–13. Audio linked to transcription; full demonstration | Changes 4.4, 4.13 |
| 14. Final-score formula and abstention | Changes 4.5, 4.11 |
| 15. Evaluation report with confusion matrix, precision, recall, F1 | Change 4.11 |
| 16. Actual test results behind 72.7%, 77%, 90.9% and 0.79 | Changes 4.8, 4.11, 4.14 |
| Summary: source of the 7,355-word vocabulary | Change 4.11 (Table 9) |

## Changes

### Change 4.1 — Chapter introduction (p. 66), add one sentence

**Location:** end of the first paragraph of Chapter 4.

::: revised
The chapter also presents the evaluation of the classification engine, the translation and lexicon results, and the results of system testing after the system was revised according to the resolutions of the panel at the final defense on December 1, 2026.
:::

### Change 4.2 — Figure 14, Admin Panel (pp. 74–75)

**Location:** the paragraph under Figure 14.

**Why:** the panel now has more tabs, and the last sentence ("Every change made by the administrator is recorded in the audit log") was not true when the manuscript was defended. It is true after the revision.

::: revised
Figure 14 shows the Admin Panel, the digital archiving module used by the authorized cultural curators. The tabs (1) give access to the Archive Entries, the Review Queue for human verification of machine classifications, the Trained Model, the Dataset and Taxonomies, the Classification Rules with the keyword repository, the Training Corpus, the Lexicon and Dictionary, the Vocabulary Review, the Evaluation History, the Audit Log, and the User Manual. The filter cards (2) show the 22 total entries, the 17 oral literature selections, the 5 folk songs, and the 4 unique genres. The administrator can search the entries (3), view, edit, or delete an entry (4), add a new entry (5), and log out (6). Every change made by the administrator is recorded in the audit log with its date and the values before and after the change.
:::

**Figure to update:** new screenshot of the Admin Panel showing all tabs.

### Change 4.3 — Figure 15, Entry Page (pp. 75–76), replace the sentence on item (7)

**Location:** "The rule-based analysis (7) explains why the system assigned the genre."

**Answers:** item 2.

::: revised
The classification analysis (7) gives the genre that the system assigned, its final score, and the rule score and machine-learning score that make up the final score, and the "Why this genre?" button explains the decision. When the system did not assign a genre, as for the entry in Figure 15, the analysis says so and gives the scores of the closest genre and the minimum it did not reach; the genre confirmed by the reviewer is shown separately. The final score is a blend of the two scores, not a probability that the genre is correct.
:::

**Figure to update:** new screenshot (guide: evidence/minutes-fixes/entry-final-score.png).

### Change 4.4 — Figure 16, New Entry Form (p. 76), replace the paragraph

**Location:** the paragraph under Figure 16.

**Answers:** items 6, 12 and 13.

**Why:** the Auto-Translate function no longer fills fields by itself, and the form now records how the transcription was produced.

::: revised
Figure 16 shows the form that the administrator uses to digitize a new piece. The form has four tabs (2): Basic Info, Content, Location, and Classification. The administrator enters the title (3), the Manobo and English titles (4), the entry type and the source (5), and the narrator and the year of collection (6). The audio recording (7) is uploaded as an MP3, WAV, OGG, or M4A file of up to 10 MB. The Content tab holds the Manobo transcription and the English and Bisaya translations. While the administrator types the Manobo text, the system suggests English and Bisaya translations under the fields, with the share of words found in verified sources; a suggestion is inserted only when the administrator clicks it, and it never replaces existing text without confirmation. For a new recording, a transcription player with slower playback and short skips helps the administrator type the lyrics while listening, and the form records how the transcription was produced and by whom. Every required field is checked before saving. When the entry is saved, it is classified with the same score card as the Classification page, its new words are added to the vocabulary review queue, and it appears at once in the Archive Explorer and on the dashboard. Back to Admin (1) returns the administrator to the Admin Panel.
:::

**Figure to update:** new screenshots of the Content tab with the translation suggestions and the transcription player (guides: evidence/phase4/ui-entry-form-suggestions.png, evidence/phase5/ui-entry-editor-player.png, evidence/phase5/ui-entry-editor-provenance.png).

### Change 4.5 — Figure 17, Classification Rules (pp. 77–78), replace the last sentence, and add Figure 17a

**Location:** "On the same page, the classification workbench lets the user select an archived entry or paste any text, run the rule-based and machine-learning classification, and see the genre, main theme, confidence score, matched rules, and explanation of each classification."

**Answers:** items 2, 3, 4 and 14.

::: revised
On the Classification page, the user can select an archived entry or type a new text, which is translated automatically, and run the classification. Figure 17a shows the result. The score card gives, for each genre, the rule score, the machine-learning score, their weighted contributions, and the final score, together with the formula and the threshold. When the system does not assign a genre, it says why: the final score is below the threshold, or the text has fewer than three words. The matched rule terms are highlighted in the Manobo text and in the translation. The themes are shown with the rule terms and the similar entries that support them, and the location is shown with its basis: named in the text, recorded with the entry, taken from the source, or not identified. In the Admin Panel, the keyword repository lists every rule term with its language, provenance, and citation, and shows how many verified entries of each genre contain it.
:::

**New figure:** Figure 17a. Classification Result with Score Card and Highlighted Evidence (guides: evidence/phase6/ui-report-summary.png and evidence/phase6/ui-report-evidence.png).

### Change 4.6 — Figure 18, Manobo Translator (pp. 78–79), add a paragraph

**Location:** after "A Verified Corpus badge marks translations from the verified corpus."

**Answers:** items 5 and 6; summary point on Bisaya and Cebuano.

::: revised
The translation appears while the user types, without a button. Verified phrases are matched before single words, and each word is counted once. Below the translation, the system shows the coverage (the number of words found in verified sources out of the total), a quality label (Verified phrase, High coverage, Partial, Low, or No match), and the list of words that have no equivalent in the lexicon. A word suggested by the learned word pairs is marked as a suggestion and is not counted as translated. The coverage shows how much of the input was found in verified sources; it does not measure whether the translation is correct.
:::

**Figure to update:** new screenshot (guides: evidence/phase7/ui-translator-phrase.png, evidence/phase2/ui-translator-coverage.png).

### Change 4.7 — New Figure 18a after Figure 18: Vocabulary Review and Lexicon Dashboard

**Location:** after the paragraph added in Change 4.6.

**Answers:** items 7, 8, 9, 10 and 11.

::: revised
Figure 18a shows the Vocabulary Review page of the Admin Panel. The lexicon dashboard (1) shows the number of distinct Manobo forms in the lexicon, the original lexicon, the words added through review, the number of words waiting for review, and the number of entries from each source. The review queue (2) lists the words found in the archive entries that are not yet in the lexicon, with how often and where each occurs, whether it occurs in the Agusan Manobo Bible, and its possible duplicates, such as spelling variants and affixed forms of listed words. The administrator approves a word only with an English or Bisaya translation or a definition, or edits or rejects it, and each decision is recorded with the reviewer and the date.
:::

**New figure:** Figure 18a. Vocabulary Review and Lexicon Dashboard (guide: evidence/phase7/ui-admin-vocabulary.png). Number the parts (1) and (2) on the screenshot.

### Change 4.8 — Figure 20, Analytics Dashboard (pp. 80–81), replace one sentence

**Location:** "Below the cards, the dashboard presents the charts of genres, themes, and municipalities and the accuracy metrics of the classification model."

**Answers:** item 16; summary point on the 7,355 figure.

::: revised
Below the cards, the dashboard presents the charts of genres, themes, and municipalities and the accuracy figures of the classification engine. These figures are labelled as in-sample leave-one-out results on the 22 archive entries, because the rule keywords, the weight, and the threshold were set using the same entries. The in-sample figures are those stored when the model was trained on December 7, 2026, before the rule keywords without a recorded origin were removed, so they still give 77.3% for the rules alone; Table 9b gives the in-sample figures with the present rules. The stricter estimate is read from the latest saved evaluation record (December 12, 2026) and is shown beside them, and the number of model features (7,358: 7,355 character sequences and 3 form features) is labelled as features, not words.
:::

**Figure to update:** new screenshot; taken again on December 12, 2026, after the rule keywords without a recorded origin were removed and the evaluation was saved again (figures/fig20-dashboard.png).

### Change 4.9 — Table 5 note (p. 82), add one sentence

**Location:** the note under Table 5.

**Why:** the items "Correctness of the genre and theme" and "Accuracy of the Manobo, English, and Bisaya word translations" are community ratings, not measured accuracy. The note keeps the two apart.

::: revised
The ratings on the correctness of the classifications and the accuracy of the translations express the judgment of the IP leaders during the demonstration. The measured performance of the classification engine and the translator is reported separately in this chapter (Tables 9 to 9d).
:::

### Change 4.10 — Paragraph after Table 8 (p. 89)

**Location:** "Each machine classification then goes to the review queue of the administrator, who compares the predicted genre, confidence score, and matched rules… the model is retrained and saved as a new dated version in the audit log."

**Answers:** item 2.

::: revised
For every entry, the text first passes through the cleaning step recommended by the IT expert, in which answer labels and bracketed answers are removed, and the Manobo transcription and its English translation are classified together. Each machine classification is stored with its score card and goes to the review queue of the administrator, who sees the suggested genre with its rule score, machine-learning score, and final score, the reason if the system did not assign a genre, and the matched rules. The administrator confirms or corrects the genre and marks the entry as verified; a result marked Unclassified cannot be confirmed as a genre. Verified entries are added to the training set, and the model is retrained and saved as a new dated version, which goes live only if it passes the parity check and is more accurate than the majority-class baseline.
:::

### Change 4.11 — Replace Table 9 and its discussion (pp. 89–90) with "Evaluation of the Classification Engine"

**Location:** from "The supervised model was evaluated using leave-one-out cross-validation (LOOCV)…" to the end of the discussion of Table 9 ("…This also supports the request of the community to add more oral literature.").

**Answers:** items 1, 4, 15 and 16; summary point on the 7,355 figure.

**Why:** the panel asked for the actual results behind 72.7%, 77%, 90.9% and 0.79, and noted that they were not from a separate test set. Table 9 labelled 7,355 "Vocabulary size", but it is the number of features of the model. All figures below are read from the saved evaluation records in the system (Admin Panel, Evaluation History) and from the metrics stored with the models.

::: revised
Evaluation of the Classification Engine

The classification engine was evaluated on the 22 verified entries (8 riddles, 5 proverbs, 4 folktales, and 5 folk songs) with the procedure described in Chapter 3, and was then tested on five published pieces from outside the archive. Table 9 describes the trained model, and Table 9a gives the source of each figure that was reported before the revision.

Table 9. The Trained Classification Model

| Item | Value |
|---|---|
| Model version | auto-20261207-121006 (active since December 7, 2026), trained in the system |
| Algorithm | TF-IDF of character 3-to-5-letter sequences within word boundaries, plus three form features (length, answer line, question mark), with Logistic Regression (C = 1.0, balanced class weights) |
| Training data | 22 verified entries (Manobo transcription and English translation) |
| Number of model features | 7,355 character sequences (not a count of Manobo words) and 3 form features |
| Model alone, leave-one-out | Accuracy 90.9%; macro precision 0.929; macro recall 0.875; macro F1-score 0.875 |
| Majority-class baseline | 36.4% (always answering Riddle) |

Note. The 7,355 features are the distinct character sequences that the model learned from the transcriptions and translations of the 22 entries, including English sequences. They are not Manobo vocabulary; the lexicon is reported in Table 9f. The model used before December 7, 2026 (auto-20261126-141054) had the character sequences only, and its accuracy alone was 72.7% (Table 9a).

Table 9a. Source of the Figures Reported Before the Revision

| Reported figure | What it measures | Data and protocol |
|---|---|---|
| 72.7% | Accuracy of the trained model alone | Leave-one-out on the 22 entries, recorded when the model was trained |
| 77.3% ("77%") | Accuracy of the rules alone, with the rule scores normalized over eight genres; the same value is also the share of entries answered by the combined engine at the threshold of 0.35 | Same 22 entries; the rule keywords were partly written from these entries |
| 90.9% | Accuracy of the rules and the model combined (w = 0.5), without abstention | Same 22 entries; the weight was checked on the same entries |
| 0.79 | Macro precision (0.7917) and macro recall (0.7938) of the rules alone, both 0.79 to two decimals; macro F1-score 0.778 | Same 22 entries and the same leave-one-out run, stored in the record of the model shown at the defense |

Note. All four figures are stored together in the metrics of the model that was active at the defense (version auto-20261126-141054, registered November 26, 2026; the same values are in version colab-20261123-013323, registered November 23, 2026), and the dashboard at the defense displayed 72.7%, 77.3%, and 90.9% from this record (evidence/defense-record-079).

None of these four figures comes from a separate test set. The rule keywords were partly taken from the same 22 entries, and the weight and the threshold were checked on them, so the figures describe how well the engine fits the archive, not how well it classifies new texts.

To obtain a stricter estimate, the evaluation was repeated with nested leave-one-out cross-validation in which every rule keyword that occurs only in the held-out entry was removed before that entry was scored (term-held-out). Both evaluations were first saved on December 4, 2026, and were run again and saved on December 7, 2026, for the revised model (form features, and the model score alone when no genre rule matches). On December 12, 2026, the rule keywords without a recorded origin were removed from the production rules (Chapter 3), and both evaluations were run again and saved, with a fingerprint of the 22 entries. Table 9b presents the December 12 runs.

Table 9b. Evaluation of the Classification Engine on the 22 Verified Entries

| System | In-sample rules: accuracy | In-sample rules: macro F1 | Term-held-out: accuracy | Term-held-out: macro F1 | Term-held-out: coverage |
|---|---|---|---|---|---|
| Majority class | 36.4% | 0.133 | 36.4% | 0.133 | 100% |
| Rules alone | 68.2% | 0.803 | 36.4% | 0.489 | 36.4% |
| Model alone | 90.9% | 0.875 | 90.9% | 0.875 | 100% |
| Rules + model, w = 0.5, τ = 0.35 (system as deployed) | 95.5% | 0.964 | 90.9% | 0.936 | 90.9% |
| Rules + model, w and τ selected inside each fold | 95.5% | 0.942 | 95.5% | 0.942 | 100% |
| Rules + model, w = 0.5, no abstention | 95.5% | 0.942 | 95.5% | 0.942 | 100% |

Note. Production rule profile. An entry marked Unclassified counts as an error. Coverage is the share of entries for which a genre was given. When no genre rule matches, the model score alone is used (Chapter 3, Formula 7). Saved evaluation runs of December 12, 2026: in-sample, cmxk3ick8000iw0uroiyxeuzg; term-held-out, cmxk3ib6s0006w0urlhyt3slu. The production rules use only the 109 genre keywords with a recorded origin. Every answer the rules alone gave was correct (macro precision 1.000); their lower accuracy comes from the entries they did not answer. With all 444 genre keywords (runs of December 7, 2026), the rules alone reached 72.7% in-sample and 50.0% term-held-out, and the deployed engine 95.5% and 86.4%. For the model without form features (runs of December 4, 2026), the term-held-out accuracy was 72.7% for the model alone and 59.1% for the deployed engine.

Table 9c. Confusion Matrix of the Deployed Engine, Term-Held-Out (w = 0.5, τ = 0.35)

| Verified genre | Folktale | Proverb | Riddle | Folk Song | Unclassified |
|---|---|---|---|---|---|
| Folktale (4) | 3 | 0 | 0 | 0 | 1 |
| Proverb (5) | 0 | 4 | 0 | 0 | 1 |
| Riddle (8) | 0 | 0 | 8 | 0 | 0 |
| Folk Song (5) | 0 | 0 | 0 | 5 | 0 |

Note. Rows are the verified genres and columns the system's answers. 20 of 22 entries were classified correctly (90.9%); all 20 entries that were answered were correct. The two entries not answered are the proverb "Panultihon" (Peace and cure loneliness) and the folktale "Yumad diya tu bubungan" (The Mountain Native); no genre rule matched either, and the model score (0.327 and 0.329) was below the threshold.

Discussion: When the rule keywords are scored on the same entries from which they were partly written, the deployed engine reaches 95.5%, and the one entry it does not answer is a folktale. When the keywords that occur only in the held-out entry are removed, the rules alone fall from 68.2% to 36.4%: they answer 8 of the 22 entries, all correctly. The deployed engine falls to 90.9%: it answers 20 entries, all correctly, and leaves one proverb and one folktale Unclassified for the administrator. The trained model alone also reaches 90.9%, but its two errors are wrong answers (two folktales called folk songs). Without abstention, and with the weight and the threshold selected inside each fold, the combined engine reaches 95.5%, because the rules correct one of the two folktales. Before the keywords without a recorded origin were removed, the rules pulled two proverbs to the wrong genre under the same test (deployed engine 86.4%); with only sourced keywords, the rules gave no wrong answer. The difference between the combined engine and the model alone is one entry of 22, which is within the variation of so small a set, so the main contribution of the rules is that every rule answer is explained by sourced keywords and that the engine abstains instead of giving a wrong genre.

The form features raised the accuracy of the model alone from 72.7% to 90.9% on the same 22 entries. Part of this gain comes from the answer feature: all 8 riddles in the archive are recorded with an answer line and no other entry has one, so the feature identifies the archive's riddles by the way they were recorded, not by their content. The model alone and the deployed engine also classified all five folk songs correctly. This may reflect the style of the source rather than the genre: all five folk songs come from Maravilla (2024) and all other entries from Catipay and Curato (2024), so the two cannot be separated with the present data. The themes shown for archive entries are also in-sample: for all 63 themes shown on the 22 entries, the entry's own verified record was among the similar entries that support the theme, and the system discloses this.

Hold-Out Test on Published Pieces

To test the engine on texts it had never seen, five pieces printed by Diansig et al. (2024) were used: one folk song (printed in excerpts), one riddle, and three proverbs, with the genre given by those authors. The engine was trained on all 22 verified entries and tested only on the five pieces. The test was first run on December 7, 2026, with the system as it then was. After the form features and the zero rule weight when no rule matches were added (Chapter 3, Formulas 5 to 7), it was run again and saved (evaluation run cmxd82idw0001x0urx4i01oo4). Table 9d presents both results.

Table 9d. Hold-Out Test on Five Published Pieces (Diansig et al., 2024)

| Piece | Genre given by the authors | Before: model alone | Before: deployed engine | After: model alone | After: deployed engine (final score) |
|---|---|---|---|---|---|
| "Si Aken" (excerpts) | Folk Song | Riddle | Unclassified | Folk Song | Unclassified (0.329) |
| Riddle (answer "Wayig") | Riddle | Riddle | Unclassified | Proverb | Proverb (0.365) |
| Proverb on the carabao with four feet | Proverb | Riddle | Unclassified | Proverb | Proverb (0.362) |
| Proverb on a woman and an egg | Proverb | Riddle | Unclassified | Proverb | Proverb (0.368) |
| Proverb on the hardest stone | Proverb | Riddle | Unclassified | Proverb | Proverb (0.350) |
| Correct | | 1 of 5 | 0 of 5 (none answered) | 4 of 5 | 3 of 5 (4 answered) |

Note. Before: the system as defended (character sequences only; rule weight 0.5 in every case). After: the revised system. The test was repeated on December 12, 2026, after the rule keywords without a recorded origin were removed, with the same results (dry run, not saved; evidence/sourced-only-20261212/holdout-leksika-recheck.txt). No genre rule matched any of the five pieces, so the rules alone answered none of them, before and after. The majority class (Riddle) would be correct on 1 of 5. Evidence: evidence/holdout/leksika-2024.json, leksika-2024-before.txt, leksika-2024-after.txt.

Discussion: Before the change, the model called every piece a riddle, and the deployed engine answered none: no genre rule matched, so the rule part gave every genre 0.25, and with a weight of 0.5 a final score of 0.35 would have needed a model probability of at least 0.45, which no piece had. After the change, the model alone was correct on 4 of the 5 pieces. The deployed engine answered 4 and was correct on 3; it did not answer the folk song, whose final score (0.329) was below the threshold. The riddle was called a proverb. The article prints its answer ("Wayig") separately, and the test file left the answer out, so the answer feature was 0 and the short text looked like a proverb; this shows how much the model relies on the answer line. The final score of the third proverb, 0.350, is exactly at the threshold after rounding; the engine compares the score shown to the user, rounded to three decimals, so it was answered. All four answers have final scores between 0.350 and 0.368, barely above the threshold, and a verse of the Agusan Manobo Bible, which is not oral literature, receives 0.364 (Results of System Testing), so the scores of these answers do not show that the engine is sure of them.

These results must be read with three limits. The test has only five pieces, so one piece changes the accuracy by 20 percentage points. The article does not state the Manobo variety of the song and the riddle; the article explains the riddle's answer "wayig" as water, while the archive writes "wuhig" (as in "Diwata duun tu wuhig", The Fairy of the Stream), so the pieces may come from another variety. And the form features and the zero rule weight were added after the first run had shown the problem, so the second run is not a blind test. With 22 entries, one entry changes the accuracy on the archive by 4.5 percentage points, and the figures above remain estimates on the data from which the engine was built. A blind test on new pieces whose genres are assigned by an expert, never used to write the rules or to train the model, is still needed. [TO VERIFY: minutes item 1 also asks to show the classification of a new uploaded entry. Classify one of the five pieces on the Classification page, which does not save it, and add the screenshot as Figure 17b.]

Figure 17b shows the third piece, the proverb on the carabao, entered on the Classification page of the system as new text, with the English translation printed by Diansig et al. (2024). No genre rule matched the piece, so the rule weight was set to 0 and the final score equals the model score: the rule-based score of Proverb is 25.0%, the model score 36.2%, and the final score 36.2%, which reaches the minimum of 35%, so the piece is classified as Proverb. The score card states the formula used for this piece. The text was classified without being saved to the archive. The explanation box at the top right is written by an AI model from the evidence shown; the scores come from the engine.
:::

**Note on the table layout:** Table 9b has six columns. If it is too wide for your page, split it into two tables (in-sample and term-held-out). Evidence: evidence/sourced-only-20261212/nested-cv-results.txt (December 12 runs, Tables 9b and 9c); evidence/defense-record-079 (Table 9a); evidence/form-features-20261207/nested-cv-results.txt (December 7 runs); evidence/phase3/nested-cv-results.txt and evidence/phase7/nested-cv-results-rerun.txt (earlier model); evidence/holdout/ (Table 9d). Table 9d has six columns; set it in a smaller font or landscape if needed.

### Change 4.12 — New subsection after "Evaluation of the Classification Engine": "Translation and Lexicon Results"

**Answers:** items 5, 7, 8, 9, 10 and 11.

::: revised
Translation and Lexicon Results

The translator was tested with inputs read from the system's own lexicon, phrase table, and review queue, so that no Manobo word was typed in by the testers. Table 9e presents the results.

Table 9e. Translation Tests

| Test | Input | Result | Status |
|---|---|---|---|
| Known word | abot | "arrive", coverage 100% | Passed |
| Unknown word | diyat (in the review queue, no meaning yet) | Not presented as translated; listed as untranslated; nothing added to the lexicon | Passed |
| Known phrase | bubungan si kanak pig ugpaan | "the mountains are my home", Verified phrase | Passed |
| Unknown phrase | tu maintok pad angud | Translated word by word, 3 of 4 words; "angud" listed; Partial | Passed |
| Two sentences | Two stored phrases in one input | Both translated as phrases | Passed |
| Word with several meanings | katribuhan (three stored meanings) | The first stored meaning is always used; the other meanings are not shown | Needs improvement |
| Incomplete translation | abot diyat | Coverage 50%, Partial, "diyat" listed | Passed |
| Manobo to Bisaya | Phrase of the third test | "ang bukid maoy akong gipuy-an" | Passed |
| English to Manobo | English side of the third test | The stored Manobo phrase | Passed |
| Empty input | (none) | Refused | Passed |

Note. Each archive text is stored with its own translation, so an archive text translates completely as a verified phrase. This shows that the stored translations are retrieved, not that new texts are translated well. The tests check that stored translations are returned and labelled correctly; whether a stored translation is correct Manobo can only be judged by a speaker.

All 22 entries were scanned for vocabulary, and the lexicon was then expanded with the Agusan Manobo dictionary of SIL Philippines (Gelacio et al., 2000). Table 9f presents the result.

Table 9f. Lexicon and Vocabulary Extraction

| Measure | Count |
|---|---|
| Original lexicon rows (158 SIL Webonary and 108 archive words) | 266 |
| Distinct Manobo forms in the original lexicon | 198 |
| Entries imported from the SIL Agusan Manobo dictionary (Gelacio et al., 2000) | 4,950 |
| Lexicon word rows after the import | 5,216 |
| Distinct Manobo forms after the import | 5,148 |
| Word tokens in the titles and transcriptions of the 22 entries | 1,297 |
| Tokens covered by the original lexicon | 524 (40.4%) |
| Tokens covered by the lexicon after the import | 791 (61.0%) |
| Distinct forms placed in the review queue (scan before the import) | 406 |
| Queued forms now found in the lexicon (103 directly, 16 as a root with an affix) | 119 |
| Distinct forms still not in the lexicon | 287 |
| Queued forms that also occur in the Agusan Manobo New Testament | 110 |
| Queued forms with a possible duplicate or spelling variant | 116 |
| Queued forms approved so far | 0 |

Discussion: The panel asked that the lexicon grow from 266 toward about 1,000 words. The 266 figure counted lexicon rows, which represent 198 distinct forms because some words have more than one meaning or source. With the 4,950 entries of the SIL dictionary (Gelacio et al., 2000), the lexicon now holds 5,148 distinct forms, and the share of the archive's words that the lexicon covers rose from 40.4% to 61.0%. The coverage was computed on December 12, 2026 with the same word check that the vocabulary scan uses, without changing the queue. The 287 forms that are still unknown include particles, personal names, Bisaya and Spanish loanwords, and spelling variants of one another; each needs a meaning from a speaker or a cited source before approval. Coverage is the share of words found in the lexicon; whether each dictionary meaning fits the sense of a word in a given text can be judged only by a speaker.
:::

**Evidence:** evidence/phase7/test-api.txt (T1–T10); evidence/phase2/vocabulary-scan.txt; evidence/lexicon-sil-20261212/ (coverage after the dictionary import, translation tests rerun with 9 of 9 passed, and live translator checks).

### Change 4.13 — New subsection: "Audio and Transcription"

**Answers:** items 12 and 13.

::: revised
Audio and Transcription

No speech-recognition model exists for Agusan Manobo: the MMS project lists the language for language identification only. The system therefore links a new recording to the analysis through manual transcription, recording how each transcription was produced. Twenty-one archived recordings with human transcriptions (1,086 words, about 16 minutes) form the set on which any future speech-recognition model would have to be measured before its drafts could be used.

[TO VERIFY: items 13 and P7-3. The full demonstration (upload a new recording, type its lyrics, classify and translate it, and show the result) has not been carried out on the deployed system, because it creates a new entry in the live archive. Carry it out with a real new recording, then describe it here with a figure, or state that it was demonstrated to the panel.]
:::

**Evidence:** evidence/phase5/asr-eval-set.txt.

### Change 4.14 — Replace "Results of System Testing" (p. 91)

**Location:** the whole subsection.

**Answers:** items 1 and 16.

**Why:** the current text reports the in-sample 90.9% versus 77.3% as meeting the functional suitability criterion, and the parity figures refer to an earlier model.

::: revised
Results of System Testing

The system was tested as described in Chapter 3. Because the testing copy shares the live database, every database test ran inside a transaction that was rolled back, every request test either only read data or was refused before anything was written, and the number of rows in every affected table was compared before and after each run. No archived record was changed by testing. Table 11 summarizes the results.

Table 11. Summary of System Testing

| Test suite | Tests run | Passed | Needs improvement | Failed |
|---|---|---|---|---|
| Requests to the running system (login, access control, translation, classification, retrieval, review) | 45 | 43 | 2 | 0 |
| Database (saving, linking, duplicates, approval, evaluation records, audit log) | 14 | 14 | 0 | 0 |
| Decision layer (score card, selection, metrics, location, highlighting) | 15 | 15 | 0 | 0 |
| Translation pipeline | 8 | 8 | 0 | 0 |
| Vocabulary extraction and duplicate detection | 14 | 14 | 0 | 0 |
| Lexicon import | 11 | 11 | 0 | 0 |
| Transcription provenance and error rates | 12 | 12 | 0 | 0 |

The two items that need improvement are these. First, logging out removes the session from the browser, but a copy of the session token made before logout remains valid until it expires. Second, a word with several stored meanings is always translated with its first meaning (Table 9e).

For all 22 entries, the classification saved with an entry was identical to the result of the Classification page, and the machine-learning scores and rule scores of the system equaled, within rounding, those of the active model and the rules run separately on the same text. The trainer in the system reproduced the Colab notebook (largest difference in probability, 0.00015; same leave-one-out results), and the model with form features reproduced its own probabilities when it was stored. The saved evaluation was run again and gave identical results. A text outside the archive and the training data (a verse of the Agusan Manobo Bible, Mark 1:1) passed through the whole pipeline. Before the revision of December 7, 2026, it was marked Unclassified (final score 0.26). With the revised engine, no genre rule matches it, the model score alone is used, and it was given Proverb with a final score of 0.364, as high as the correct answers of the hold-out test (Table 9d). The threshold therefore no longer keeps a text that is not oral literature from receiving a genre, and every result still needs the review of an administrator.

Against the criteria in Table 2, the functional requirements work with no critical defect, every evaluation is saved and reproducible, and the classification is the same in repeated tests. The evaluation reports the combined engine against both the rules alone and the model alone (Table 9b). Usability and performance efficiency were rated by the IP leaders, as reported in Table 5.

Not tested: the upload of a new recording to storage and the creation of an entry through the system, because both write to the live archive, and the classification of new recordings, because none has been supplied. [TO VERIFY: P7-3 and Q3.]
:::

**Evidence:** evidence/minutes-fixes/test-api.txt, test-database.txt; evidence/phase7/ (suite-test-*.txt, eval-nested-rerun.txt); evidence/form-features-20261207/ (suite-test-decision.txt and suite-test-auto-trainer.txt of December 7, 2026, and c9-bible-verse-recheck.txt). The request tests were run again on December 7, 2026 against the revised system (evidence/final-20261207/test-api.txt: 43 passed, 2 need improvement, 0 failed, no row changed), with the final-score check updated to the rule weight of 0 when no genre rule matches; the decision-layer tests were also rerun (evidence/final-20261207/suite-test-decision.txt, 15 of 15). The request tests were run again on December 12, 2026, after the rule keywords without a recorded origin were removed (evidence/sourced-only-20261212/test-api.txt): 43 passed, 2 need improvement, 0 failed, and no row changed; with the present rules, the rule weight is 0 for 7 of the 22 entries. A first run that day failed one test (R7, HTTP 500) because a worker process of the development server had crashed; after the server was restarted, the whole suite was run again (the first run is kept as test-api-run1-worker-crash.txt). The other counts are those of the final runs on December 6, 2026.

## Items to verify before submission

| Mark | Change | What is needed | Decision |
|---|---|---|---|
| Independent test | 4.11 | Partly done: five published pieces (Table 9d). New expert-labelled pieces for a blind test | Q3 |
| New uploaded entry | 4.11 | Done: Figure 17b (figures/fig17b-holdout-classification.png, local server, December 7, 2026). Still to do: a new recording uploaded and classified (item 13) | Item 1 |
| Lexicon counts and sources | 4.12 | Counts at submission; imported dictionaries | Q4 |
| Full demonstration | 4.13 | Upload a new recording and show the result | P7-3, item 13 |
| Untested writes | 4.14 | Approval to test upload and entry creation | P7-3 |
