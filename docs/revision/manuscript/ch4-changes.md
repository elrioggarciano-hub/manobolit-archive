# Chapter 4 (Results and Discussion): Revision Changes

Base document: Manuscript_Chapter_1-5_Final nagud.pdf (30 November 2026), the version defended on 1 December 2026. Page numbers are the printed page numbers of that PDF. Revision date: 6 December 2026.

## How to use this document

Each change gives its location, the current text (shortened), the revised text to paste into your Word file, and the minutes item it answers. Text marked **[TO VERIFY: …]** needs a decision or data from the proponents; all marks are listed at the end.

The community validation (Tables 3 to 6 and 10, and their discussions) is not changed. Those are the ratings and words of the IP leaders and the validator, and only the proponents can report them. The changes concern the description of the revised system and the results that the system itself produced.

**Screenshots.** The revised system has not yet been deployed: manobolit-archive.vercel.app still runs the version demonstrated on November 27. The figures listed below must be captured from the deployed system after the revision is deployed. The screenshots named in the notes were taken from the development copy and can be used as a guide. [TO VERIFY: deploy the revised system, then replace Figures 14 to 20 and add the new figures.]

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
The classification analysis (7) gives the genre that the system assigned, its final score, and the rule score and machine-learning score that make up the final score, and the "Why this genre?" button explains the decision. The final score is a blend of the two scores, not a probability that the genre is correct.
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
Below the cards, the dashboard presents the charts of genres, themes, and municipalities and the accuracy figures of the classification engine. These figures are labelled as in-sample leave-one-out results on the 22 archive entries, because the rule keywords, the weight, and the threshold were set using the same entries. The stricter estimate from the saved evaluation records is shown beside them, and the number of model features (7,355) is labelled as features, not words.
:::

**Figure to update:** new screenshot (guide: evidence/minutes-fixes/dashboard-labels.png).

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

**Why:** the panel asked for the actual results behind 72.7%, 77%, 90.9% and 0.79, and noted that they were not from a separate test set. Table 9 labelled 7,355 "Vocabulary size", but it is the number of features of the model. All figures below are read from the saved evaluation records in the system (Admin Panel, Evaluation History) and from the metrics stored with the active model.

::: revised
Evaluation of the Classification Engine

The classification engine was evaluated on the 22 verified entries (8 riddles, 5 proverbs, 4 folktales, and 5 folk songs) with the procedure described in Chapter 3. Table 9 describes the trained model, and Table 9a gives the source of each figure that was reported before the revision.

Table 9. The Trained Classification Model

| Item | Value |
|---|---|
| Model version | auto-20261126-141054 (active) |
| Algorithm | TF-IDF of character 3-to-5-letter sequences within word boundaries, with Logistic Regression (C = 1.0, balanced class weights) |
| Training data | 22 verified entries (Manobo transcription and English translation) |
| Number of model features | 7,355 character sequences (not a count of Manobo words) |
| Model alone, leave-one-out | Accuracy 72.7%; macro precision 0.729; macro recall 0.706; macro F1-score 0.689 |
| Majority-class baseline | 36.4% (always answering Riddle) |

Note. The 7,355 features are the distinct character sequences that the model learned from the transcriptions and translations of the 22 entries, including English sequences. They are not Manobo vocabulary; the lexicon is reported in Table 9e.

Table 9a. Source of the Figures Reported Before the Revision

| Reported figure | What it measures | Data and protocol |
|---|---|---|
| 72.7% | Accuracy of the trained model alone | Leave-one-out on the 22 entries, recorded when the model was trained |
| 77.3% ("77%") | Accuracy of the rules alone, with the rule scores normalized over eight genres; the same value is also the share of entries answered by the combined engine at the threshold of 0.35 | Same 22 entries; the rule keywords were partly written from these entries |
| 90.9% | Accuracy of the rules and the model combined (w = 0.5), without abstention | Same 22 entries; the weight was checked on the same entries |
| 0.79 | [TO VERIFY: decision D5. The stored figures closest to 0.79 are the macro precision (0.792) and macro recall (0.794) of the rules alone recorded with the model, and the macro F1-score of the rules alone (0.795) in the saved evaluation of December 4, 2026. State which one the manuscript reported.] | Same 22 entries |

None of these four figures comes from a separate test set. The rule keywords were partly taken from the same 22 entries, and the weight and the threshold were checked on them, so the figures describe how well the engine fits the archive, not how well it classifies new texts.

To obtain a stricter estimate, the evaluation was repeated with nested leave-one-out cross-validation in which every rule keyword that occurs only in the held-out entry was removed before that entry was scored (term-held-out). Both evaluations were saved in the system on December 4, 2026, with a fingerprint of the 22 entries, and were reproduced with identical results on December 6, 2026. Table 9b presents them.

Table 9b. Evaluation of the Classification Engine on the 22 Verified Entries

| System | In-sample rules: accuracy | In-sample rules: macro F1 | Term-held-out: accuracy | Term-held-out: macro F1 | Term-held-out: coverage |
|---|---|---|---|---|---|
| Majority class | 36.4% | 0.133 | 36.4% | 0.133 | 100% |
| Rules alone | 72.7% | 0.795 | 50.0% | 0.563 | 72.7% |
| Model alone | 72.7% | 0.689 | 72.7% | 0.689 | 100% |
| Rules + model, w = 0.5, τ = 0.35 (system as deployed) | 77.3% | 0.859 | 59.1% | 0.656 | 68.2% |
| Rules + model, w and τ selected inside each fold | 90.9% | 0.902 | 50.0% | 0.509 | 77.3% |
| Rules + model, w = 0.5, no abstention | 90.9% | 0.902 | 72.7% | 0.689 | 100% |

Note. Production rule profile. An entry marked Unclassified counts as an error. Coverage is the share of entries for which a genre was given. Saved evaluation runs: in-sample, cmx8o09f5000ikcurxfu1bueb; term-held-out, cmx8o084d0006kcuryk8g8u4l (December 4, 2026). The rules alone in this table normalize their scores over the four genres that have verified entries, which gives 72.7% instead of the 77.3% in Table 9a.

Table 9c. Confusion Matrix of the Deployed Engine, Term-Held-Out (w = 0.5, τ = 0.35)

| Verified genre | Folktale | Proverb | Riddle | Folk Song | Unclassified |
|---|---|---|---|---|---|
| Folktale (4) | 2 | 0 | 0 | 0 | 2 |
| Proverb (5) | 0 | 1 | 1 | 1 | 2 |
| Riddle (8) | 0 | 0 | 5 | 0 | 3 |
| Folk Song (5) | 0 | 0 | 0 | 5 | 0 |

Note. Rows are the verified genres and columns the system's answers. 13 of 22 entries were classified correctly (59.1%); 15 were answered, of which 13 (86.7%) were correct.

Discussion: When the rule keywords are scored on the same entries from which they were partly written, the combined engine reaches 90.9% without abstention, the figure reported before the revision. When the keywords that occur only in the held-out entry are removed, the rules alone fall from 72.7% to 50.0%, and the deployed engine falls from 77.3% to 59.1%. The combined engine is still more accurate than the rules alone, but it is less accurate than the trained model alone (72.7%), and selecting the weight and the threshold inside each fold did not improve on the fixed values. Under the stricter estimate, the rules therefore add explanation but no measurable accuracy over the model. The deployed engine abstains on 7 of 22 entries, and 13 of the 15 entries it answers are correct, so its answers are more reliable than its overall accuracy suggests, while the abstentions are sent to an administrator.

The model alone and the deployed engine classified all five folk songs correctly. This may reflect the style of the source rather than the genre: all five folk songs come from Maravilla (2024) and all other entries from Catipay and Curato (2024), so the two cannot be separated with the present data. The themes shown for archive entries are also in-sample: for all 63 themes shown on the 22 entries, the entry's own verified record was among the similar entries that support the theme, and the system discloses this.

With 22 entries, one entry changes the accuracy by 4.5 percentage points, and the figures above remain estimates on the data from which the engine was built. An independent test requires new pieces whose genres are assigned by an expert and that were never used to write the rules or to train the model. [TO VERIFY: decision Q3. If such pieces are collected and tested with the hold-out procedure of Chapter 3, add Table 9f with their results and the classification of the new uploaded entry. If not, keep this paragraph; the limitation is stated in Chapter 5.]
:::

**Note on the table layout:** Table 9b has six columns. If it is too wide for your page, split it into two tables (in-sample and term-held-out). Evidence: evidence/phase3/nested-cv-results.txt; evidence/phase7/nested-cv-results-rerun.txt; evidence/phase1/active-model-metrics.txt.

### Change 4.12 — New subsection after "Evaluation of the Classification Engine": "Translation and Lexicon Results"

**Answers:** items 5, 7, 8, 9, 10 and 11.

::: revised
Translation and Lexicon Results

The translator was tested with inputs read from the system's own lexicon, phrase table, and review queue, so that no Manobo word was typed in by the testers. Table 9d presents the results.

Table 9d. Translation Tests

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

All 22 entries were scanned for vocabulary. Table 9e presents the result.

Table 9e. Lexicon and Vocabulary Extraction

| Measure | Count |
|---|---|
| Original lexicon rows (158 SIL Webonary and 108 archive words) | 266 |
| Distinct Manobo forms in the original lexicon | 198 |
| Word tokens in the titles and transcriptions of the 22 entries | 1,297 |
| Tokens already covered by the lexicon | 524 (40.4%) |
| Distinct forms not in the lexicon, placed in the review queue | 406 |
| Queued forms that also occur in the Agusan Manobo New Testament | 110 |
| Queued forms with a possible duplicate or spelling variant | 116 |
| Queued forms approved so far | 0 |

Discussion: The panel asked that the lexicon grow from 266 toward about 1,000 words. The 266 figure counts lexicon rows; the rows represent 198 distinct forms because some words have more than one meaning or source. The 406 queued forms are candidates, not new words: they include particles, personal names, Bisaya and Spanish loanwords, and spelling variants of one another, and each needs a meaning from a speaker or a cited source before approval. Even if all of them were approved, the lexicon would have about 600 forms, so reaching 1,000 requires an existing dictionary or word list with a known license, imported through the review queue. [TO VERIFY: decision Q4, and the counts at submission time. If words were approved or a dictionary was imported, update Table 9e.]
:::

**Evidence:** evidence/phase7/test-api.txt (T1–T10); evidence/phase2/vocabulary-scan.txt.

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
| Decision layer (score card, selection, metrics, location, highlighting) | 14 | 14 | 0 | 0 |
| Translation pipeline | 8 | 8 | 0 | 0 |
| Vocabulary extraction and duplicate detection | 14 | 14 | 0 | 0 |
| Lexicon import | 11 | 11 | 0 | 0 |
| Transcription provenance and error rates | 12 | 12 | 0 | 0 |

The two items that need improvement are these. First, logging out removes the session from the browser, but a copy of the session token made before logout remains valid until it expires. Second, a word with several stored meanings is always translated with its first meaning (Table 9d).

For all 22 entries, the classification saved with an entry was identical to the result of the Classification page, and the machine-learning scores and rule scores of the system equaled, within rounding, those of the active model and the rules run separately on the same text. The trainer in the system reproduced the Colab notebook (largest difference in probability, 0.00015; same leave-one-out results). The saved evaluation was run again and gave identical results. A text outside the archive and the training data (a verse of the Agusan Manobo Bible) passed through the whole pipeline and was marked Unclassified, with the reason that its final score was below the threshold.

Against the criteria in Table 2, the functional requirements work with no critical defect, every evaluation is saved and reproducible, and the classification is the same in repeated tests. The evaluation reports the combined engine against both the rules alone and the model alone (Table 9b). Usability and performance efficiency were rated by the IP leaders, as reported in Table 5.

Not tested: the upload of a new recording to storage and the creation of an entry through the system, because both write to the live archive, and the classification of new recordings, because none has been supplied. [TO VERIFY: P7-3 and Q3.]
:::

**Evidence:** evidence/minutes-fixes/test-api.txt, test-database.txt; evidence/phase7/ (suite-test-*.txt, eval-nested-rerun.txt). The counts are those of the final runs on December 6, 2026; rerun them before submission if the system changes.

## Items to verify before submission

| Mark | Change | What is needed | Decision |
|---|---|---|---|
| Deployment and screenshots | Start, 4.2–4.8 | Deploy the revised system; capture Figures 14–20, 17a, 18a | — |
| "0.79" | 4.11 (Table 9a) | Which figure the manuscript reported | D5 |
| Independent test | 4.11 | New expert-labelled pieces and the hold-out test | Q3 |
| Lexicon counts and sources | 4.12 | Counts at submission; imported dictionaries | Q4 |
| Full demonstration | 4.13 | Upload a new recording and show the result | P7-3, item 13 |
| Untested writes | 4.14 | Approval to test upload and entry creation | P7-3 |
