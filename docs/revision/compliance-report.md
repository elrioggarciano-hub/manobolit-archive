# Compliance Report on the Revisions Required at the Final Defense

**Thesis title:** ManoboLit Archive: A Rule-Based Digital Classification and Retrieval System for Agusan Manobo Oral Literature and Folk Songs

**Researcher:** Lorynz W. Dultra

**Adviser:** Engr. Nancy P. Jacosalem, MIT

**Examining Committee:** Mr. Bernie S. Balighot, MIT (Chairman); Mr. Jamel D. Pandiin, MIT; Mr. Jade G. Cuartero, MIT

**Date of defense:** December 1, 2026 (Minutes of Thesis Defense, F-TGN-004)

**Date of this report:** December 13, 2026 (first prepared December 7, 2026; updated after the dictionary import and the revision of the rule keywords on December 12, 2026, and after the examining committee removed two items and renumbered the minutes on December 13, 2026)

**Revised manuscript:** Manuscript_Chapter_1-5_REVISED_v13 (tracked and clean versions, 146 pages). Page numbers in this report refer to the clean version.

## Purpose

This report states, for each of the 14 items in the revised Minutes of Thesis Defense (two items were removed by the examining committee on December 13, 2026, and the remaining items were renumbered 1 to 14) and for the points of the panel's summary, what was done, where it can be seen in the system and in the revised manuscript, how it was verified, and what remains. An item is reported as **Complied** only if it was implemented and verified by an executed test or a check in the running system. **Partly complied** names the part that is missing, and **Not yet complied** names the reason.

All accuracy figures in this report come from evaluation runs saved in the system. The first runs were saved on December 4, 2026 and reproduced on December 6, 2026; after the model was revised on December 7, 2026, and after the rule keywords without a recorded origin were removed on December 12, 2026, the runs were repeated and saved again. No figure was entered by hand.

The revised system was deployed to the public website (https://manobolit-archive.vercel.app) on December 7, 2026.

## Summary of compliance

| No. | Topic | Resolution required by the panel | Status |
|---|---|---|---|
| 1 | Classification | Rule score, model score, and final decision for every result | Complied |
| 2 | Classification | Keyword list per genre based on literature; highlight keywords | Complied |
| 3 | Classification | Criteria and evidence for theme, genre, and location | Complied |
| 4 | Translation | Increase coverage; recompute confidence; list words with no equivalent | Complied |
| 5 | Translation | Translate automatically while typing | Complied |
| 6 | Lexicon | Extract new words from all songs and oral literature | Complied |
| 7 | Lexicon | Detect new words in uploads; keep only unrecorded words | Complied |
| 8 | Lexicon | Duplicate check before saving | Complied |
| 9 | Lexicon | Admin queue to approve, edit, or reject | Complied |
| 10 | Lexicon | Lexicon page: total, newly added words, sources | Complied |
| 11 | Audio | Link audio to the analysis through transcription or lyrics | Complied |
| 12 | Results | Show the final-score formula and the abstention rule | Complied |
| 13 | Results | Evaluation page with confusion matrix, precision, recall, F1 | Complied |
| 14 | Results | Actual test results behind 72.7%, 77%, 90.9%, and 0.79 | Complied |

All 14 items are complied. The separate test set and the complete demonstration (@@ORIG@@) were removed from the required revisions by the examining committee on December 13, 2026; see "Requirements removed by the examining committee".

## Items 1 to 3: Classification

### Item 1. Contribution of the rules and the model

**Issue:** The classification results appear rule-based or hardcoded despite being described as machine learning.

**Resolution required:** Show the contribution of the rules and the machine-learning model to every result, including rule score, model score, and final decision.

**Action taken:**
- Every classification now shows a score card. For each genre, it gives the rule score, the model score, their weighted contributions, and the final score, with the formula, the threshold, and the decision.
- The model is a Logistic Regression classifier trained on the verified entries, from character sequences and three form features of the text. Its scores are computed by the model for each text, not stored in advance.
- When no genre rule matches a text, the score card shows that the rule weight is set to 0 and the model score alone is used.
- The same decision is used everywhere: on the Classification page, when an entry is saved, on the entry page, and in the Review Queue. The Review Queue now shows the rule, model, and final scores instead of a single "confidence".

**Verification:**
- For all 22 entries, the result saved with the entry was identical to the result of the Classification page.
- The model scores in the system equalled those of the trained model run separately, within rounding.

**Where to see it:**
- System: the Classification page (score card); any entry page (final score with its two parts); Admin Panel › Review Queue.
- Manuscript: Chapter 3, Formulas 5 to 8 (pp. 44–49); Chapter 4, Figures 14, 15, 17, and 17a (pp. 94–103).

**Status:** Complied.

**Note:** classifications saved before the revision have no stored breakdown; the Review Queue says so. They receive one when the entry is saved again.

### Item 2. Genre keywords based on related literature

**Issue:** The genre keywords do not appear in the actual song lyrics.

**Resolution required:** Develop a keyword list for each genre based on related literature and highlight the detected keywords in the lyrics.

**Action taken:**
- The rules are now kept in a keyword repository in the database (Admin Panel › Classification Rules). It lists every term with its genre or theme, language, provenance, and a field for its literature citation.
- Detected keywords are highlighted in the Manobo text and in the translation on every classification result.
- Table A of Chapter 2 gives, for each genre, its defining features as described in the source studies, with page numbers (Catipay and Curato, 2024; Maravilla, 2024), and the markers the system uses: the form of the text, which the trained model reads, and genre terms. None of the listed genre terms occurs in the 22 archive texts; the table says so.
- The repository holds 444 genre terms and 460 theme terms. When it was checked against the texts, 342 of the genre terms occurred in none of the 22 texts, which confirms the panel's observation. Another 42 terms occur only in entries of their own genre, which indicates that they were taken from the data rather than the literature.
- On December 7, 2026, the source and page were entered in the keyword repository for the 15 genre terms whose content words all occur in a description cited in Table A (5 riddle, 6 proverb, and 4 folk song terms; no folktale term). Another 94 terms that occur only in verified entries of their own genre were marked "discovered from verified entries". Each change is in the audit log, and the earlier values were saved (docs/revision/backups/RuleTerm-genre-pre-citations-20261207.json). These records do not change the scores.
- On December 12, 2026, the production genre rules were limited to the 109 terms with a recorded origin: 21 for Folktale, 30 for Riddle, 35 for Proverb, and 23 for Folk Song. The other 335 genre terms, which have no recorded source, were removed from the rules but not deleted: they stay in the repository, marked as not used, and can be restored when a source is found. The earlier rules were saved (docs/revision/backups/ClassificationRule-genre-pre-sourced-only-20261212.json), and each change is in the audit log.
- The evaluation was run again and saved (Chapter 4, Tables 9b and 9c). Under the stricter evaluation, the rules alone answer fewer entries (36.4%) but every answer they give is correct, and the deployed engine classified 20 of 22 correctly with no wrong answer (86.4% before the change). The request tests were run again on the revised rules (see Testing of the revised system).

**Where to see it:**
- System: Classification page (highlighted keywords); Admin Panel › Classification Rules (keyword repository).
- Manuscript: Chapter 2, Eugenio's Taxonomy (Table A); Chapter 3, the Classification Engine; Chapter 4, Tables 9b and 9c; Chapter 5, Recommendation 11.

**Status:** Complied. Every genre keyword that the system uses has a recorded origin, and the detected keywords are highlighted.

**Note:**
- Of the 109 keywords in use, 15 have a literature source with page (5 riddle, 6 proverb, and 4 folk song terms); the other 94 were discovered from the verified entries and are marked as such. No folktale keyword comes from the literature.
- The 460 theme keywords (Andres, 1985) have no recorded source yet and remain in the theme rules; recording their sources is Recommendation 11 of Chapter 5.

### Item 3. Criteria and evidence on the result page

**Issue:** The criteria for classifying the theme, genre, and location are not clearly presented.

**Resolution required:** Display the criteria and supporting evidence for each classification on the result page.

**Action taken:** The classification result now has separate sections for the genre, the themes, and the location:
- **Genre:** the score card and the highlighted rule terms.
- **Themes:** the rule terms and the similar verified entries that support each theme.
- **Location:** the place and its basis, in order of priority: named in the text, recorded with the entry, or taken from the source. If none applies, the result says "Location Not Identified". A place name shared by two places is not used.

**Where to see it:**
- System: the Classification page and the classification report of each entry.
- Manuscript: Chapter 3, processing steps; Chapter 4, Figure 17a.

**Status:** Complied.

**Note:** for archive entries, each theme is supported by the entry's own verified record among the similar entries. The system and Chapter 4 disclose this.

**Note:** the recorded locations were checked against the source studies. Three folk songs had been entered at Barangay Tudela, but Maravilla (2024, p. 36) records them at Sta. Maria, Trento; their locations were corrected on December 12, 2026 (audit log; earlier values saved), and the Dashboard map now follows the source study (Chapter 3, Implementation).

## Items 4 and 5: Translation

### Item 4. Lexicon coverage and confidence

**Issue:** The automatic translation confidence is only 22%, and the English translation contains many errors.

**Resolution required:** Increase lexicon coverage, recompute the confidence score, and identify words that have no equivalent in the lexicon.

**Action taken:**
- **Confidence recomputed:** the "confidence" was replaced by coverage, the share of input words translated from verified sources (phrases, lexicon words, and affix decomposition). It is shown with a quality label: Verified phrase, High, Partial, Low, or No match.
- **Words with no equivalent:** every untranslated word is listed below the translation.
- **Learned suggestions:** word pairs learned from the parallel texts are shown as suggestions and are not counted as translated.
- **Phrase-level translation:** phrases are matched before single words.
- **Coverage increased:** 4,950 entries of the Agusan Manobo dictionary of SIL Philippines (Gelacio et al., 2000) were added to the lexicon on December 12, 2026. The share of the archive's words found in the lexicon rose from 40.4% to 61.0% (791 of 1,297 word tokens).
- **Testing:** nine of ten translation tests passed. A word with several stored meanings is always given its first meaning; this needs improvement. After the dictionary import, the nine translation pipeline tests were run again and all passed, and the live translator translated words from the dictionary in both directions (for example, abaga to "shoulder" and "shoulder" to abaga).

**Where to see it:**
- System: the Manobo Translator; the translations suggested in the New Entry form and on the Classification page.
- Manuscript: Chapter 3, Translation (Formula 12a, pp. 50–54); Chapter 4, Figure 18 and Table 9e (pp. 104, 126–127).

**Status:** Complied. Coverage has increased, the confidence is recomputed as coverage, and the untranslated words are identified.

**Remaining:** coverage rises further only when the 287 words still unknown are approved with meanings (items 6 and 9). Whether a dictionary meaning fits a word in a given text, and the errors in the English translations, can be judged only by speakers. The system does not invent translations.

### Item 5. Automatic translation

**Issue:** The user still needs to press a button before the translation is generated.

**Resolution required:** Make the translation automatic while typing or immediately after input.

**Action taken:**
- The Translator translates while the user types, 0.4 seconds after the last keystroke, with no button.
- The New Entry form and the Classification page also suggest translations automatically. A suggestion is inserted only when the administrator clicks it.

**Where to see it:**
- System: the Manobo Translator; the New Entry form (Content tab).
- Manuscript: Chapter 4, Figures 16 and 18.

**Status:** Complied.

## Items 6 to 10: Lexicon Expansion

### Item 6. Extraction of new words

**Issue:** The lexicon contains only 266 words and needs to be expanded, ideally to approximately 1,000 words.

**Resolution required:** Upload all folk songs and oral literature and extract additional Manobo words that are not yet included in the existing lexicon.

**Action taken:**
- All 22 entries (17 oral literature selections and 5 folk songs) were scanned.
- Of their 1,297 word tokens, 524 (40.4%) were in the original lexicon.
- The remaining 406 distinct forms were placed in the review queue. Of these, 110 also occur in the Agusan Manobo New Testament, and 116 are flagged as possible duplicates or spelling variants.
- The 266 words of the original lexicon are 266 rows, which represent 198 distinct forms.
- **Lexicon expanded:** 4,950 entries of the Agusan Manobo dictionary of SIL Philippines (Gelacio et al., 2000), each with its English meaning, were imported on December 12, 2026, with the source recorded on every entry and the import written to the audit log. The lexicon now has 5,216 word rows, representing 5,148 distinct forms, and covers 791 of the 1,297 word tokens (61.0%).
- Of the 406 queued forms, 119 are now found in the lexicon (103 directly, 16 as a dictionary root with a known affix); 287 remain unknown.

**Where to see it:**
- System: Admin Panel › Vocabulary Review.
- Manuscript: Chapter 3, Vocabulary Extraction and Review (pp. 53–54); Chapter 4, Figure 18a and Table 9f (pp. 105, 126–127).

**Status:** Complied. The extraction is done, and the lexicon has grown beyond the 1,000 words asked for.

**Remaining:**
- The 287 forms still unknown are candidates, not confirmed words. They include particles, personal names, loanwords, and spelling variants. None has been approved, because each needs a meaning from a speaker or a cited source.
- The permission or licence under which the SIL dictionary data is used should be kept with the project records.

The counts are those of December 12, 2026 (evidence/lexicon-sil-20261212).

### Item 7. Automatic detection of new words

**Issue:** Newly uploaded materials should automatically detect new Manobo words.

**Resolution required:** Compare uploaded words against the existing lexicon and save only words that are not yet recorded.

**Action taken:**
- When an entry is created or edited, its words are compared with the lexicon.
- Known words, including known affixed forms, are skipped.
- Only unrecorded forms are added to the review queue.
- A new word never enters the lexicon by itself.

**Where to see it:**
- System: Admin Panel › Vocabulary Review, after saving an entry.
- Manuscript: Chapter 3, Vocabulary Extraction and Review.

**Status:** Complied. It was verified by tests of the detection and of saving.

### Item 8. Duplicate checking

**Issue:** Words that already exist in the database should not be saved again.

**Resolution required:** Implement a duplicate-checking mechanism before saving new words.

**Action taken:**
- A word already in the lexicon or in the queue is refused before saving.
- The database also enforces uniqueness.
- Possible duplicates are shown to the reviewer: spelling variants, affixed forms of listed words, and similar spellings by edit distance.
- Two forms are never merged automatically.

**Where to see it:**
- System: Admin Panel › Vocabulary Review.
- Manuscript: Chapter 3, Formula 12b.

**Status:** Complied.

### Item 9. Administrator review queue

**Issue:** The administrator should have the authority to approve newly detected words.

**Resolution required:** Develop an admin review queue where newly detected words can be approved, edited, or rejected.

**Action taken:**
- The Vocabulary Review queue lets the administrator approve, edit, or reject each word. A word can be approved only with a translation or a definition.
- Each decision is recorded in the audit log, with the reviewer, the date, and the values before and after.

**Where to see it:**
- System: Admin Panel › Vocabulary Review; Admin Panel › Audit Log.
- Manuscript: Chapter 4, Figure 18a.

**Status:** Complied.

### Item 10. Lexicon dashboard

**Issue:** The system should show which Manobo words have already been added.

**Resolution required:** Create a lexicon page or dashboard displaying the total number of words, newly added words, and their sources.

**Action taken:** the lexicon dashboard shows:
- the number of distinct Manobo forms and the original lexicon rows;
- the words added through review;
- the words waiting for review;
- the number of entries from each source;
- the latest additions.

**Where to see it:**
- System: Admin Panel › Vocabulary Review.
- Manuscript: Chapter 4, Figure 18a.

**Status:** Complied.

## Item 11: Audio Processing

### Item 11. Linking audio to the analysis

**Issue:** The recorded song uploaded to the website is not included in the analysis.

**Resolution required:** Connect audio uploads to the analysis process through transcription or manual lyrics entry linked to the audio before classification.

**Action taken:**
- A new recording is linked to the analysis through manual lyrics entry. The entry editor has a transcription player with slower playback and short skips.
- The system records how each transcription was produced: copied from the source study, typed while listening, or drafted automatically.
- The transcription is then classified and translated like any other text, and the classification report shows the recording.
- Automatic speech recognition is not used, because no speech-recognition model exists for Agusan Manobo. An automatic draft could be stored only as a draft for a person to review.
- Twenty-one archived recordings with human transcriptions (1,086 words) are kept for measuring any future model.

**Where to see it:**
- System: New Entry form (audio upload and Content tab); the classification report of an entry.
- Manuscript: Chapter 3, Audio and Transcription; Chapter 4, Figure 16 and Audio and Transcription.

**Status:** Complied, through manual lyrics entry.

## Items 12 to 14: Results and Metrics Visible in the System

### Item 12. Final-score formula and abstention

**Issue:** The formula for the final score and the decision with abstention is not displayed in the system.

**Resolution required:** Display how the final score is calculated and explain when the system abstains from making a classification.

**Action taken:**
- Every score card displays the formula: Final score = 0.5 × rule score + 0.5 × model score; when no genre rule matches, the model score alone is used, and the score card says so.
- The system abstains (Unclassified) when the best final score is below 0.35 or the text has fewer than three words.
- The reason for abstaining is shown, and the entry is sent to the administrator.

**Where to see it:**
- System: the Classification page.
- Manuscript: Chapter 3, Formulas 7 and 8 (pp. 46–49); Chapter 4, Figure 17a (p. 100).

**Status:** Complied.

### Item 13. Evaluation page

**Issue:** Precision, recall, and F1-score are not presented.

**Resolution required:** Add an evaluation page or report containing a confusion matrix, precision, recall, and F1-score.

**Action taken:** The Evaluation History page lists every saved evaluation run with:
- its date, protocol, and data;
- accuracy and coverage;
- precision, recall, and F1-score, macro and weighted, with their definitions;
- the confusion matrix and the prediction for every entry.

**Where to see it:**
- System: Admin Panel › Evaluation History.
- Manuscript: Chapter 3, Formula 14 (pp. 73–74); Chapter 4, Tables 9b, 9c, and 9d (pp. 119–122).

**Status:** Complied.

### Item 14. Basis of the reported figures

**Issue:** The basis of the 72.7%, 77%, and 90.9% accuracy figures and the 0.79 score is unclear.

**Resolution required:** Save and present the actual test results, including the test set, testing date, and results, to support every reported figure.

**Action taken:**
- Each figure was traced to its source. All were computed by leave-one-out on the 22 verified entries when the model was trained.
- 72.7% is the accuracy of the trained model alone.
- 77.3% ("77%") is the accuracy of the rules alone, and also the share of entries answered by the combined engine.
- 90.9% is the accuracy of the rules and the model combined, without abstention.
- 0.79 is the macro precision (0.7917) and the macro recall (0.7938) of the rules alone, both 0.79 to two decimals. It is stored in the same record as the other three figures: the metrics of the model shown at the defense (version auto-20261126-141054, November 26, 2026, and the earlier version colab-20261123-013323), from which the defense dashboard displayed 72.7%, 77.3%, and 90.9% (evidence/defense-record-079).
- They were recomputed and saved as evaluation runs dated December 4, 2026, each with a fingerprint of the 22 entries, and the rerun of December 6, 2026 gave identical results. The runs of the revised model were saved on December 7, 2026, and the runs with the revised rules on December 12, 2026.
- The stricter estimates (see "Separate test set" under "Requirements removed by the examining committee") were saved in the same way.
- The Dashboard now labels these figures as in-sample, not an independent test, and shows the stricter estimate beside them.

**Where to see it:**
- System: Admin Panel › Evaluation History; the Analytics Dashboard.
- Manuscript: Chapter 4, Figure 20 and Tables 9 to 9d (pp. 108, 117–122).

**Status:** Complied. The source of every figure, including 0.79, is identified, and all are saved with their data, date, and results (Chapter 4, Table 9a).

**Note:** none of these figures is a result on a separate test set, because the rule keywords were partly written from the same 22 entries; the first hold-out test is reported under "Separate test set" in "Requirements removed by the examining committee".

## Requirements removed by the examining committee

On December 13, 2026, the examining committee removed two requirements from the revisions: the separate test set (item 1 of the original minutes) and the complete demonstration (item 13 of the original minutes). The remaining items were renumbered 1 to 14 in the minutes. The work done for these two requirements before their removal is kept below for reference.

### Separate test set (former item 1)

**Issue:** The system was tested using the same 22 entries used for training, with no testing on data outside the dataset.

**Resolution required:** Prepare a separate test set that is not included in training and demonstrate that classification works on a new uploaded entry.

**Action taken:**

1. No Agusan Manobo pieces with expert-assigned genres exist outside the 22 entries of the two source studies, so a large separate test set could not be prepared.
2. The evaluation on the 22 entries was redone so that it no longer uses the test entry's own information. It uses leave-one-out cross-validation with the weight and threshold chosen inside each fold (nested), and every rule keyword that occurs only in the held-out entry is removed before that entry is scored (term-held-out).
3. A hold-out procedure for new pieces was built. It trains on all verified entries, tests only on the new pieces, and refuses any piece that is a near-copy of a training entry (character 5-gram similarity of 0.8 or more).
4. First hold-out test: five pieces printed by Diansig et al. (2024) in the journal *Leksika* (one folk song, one riddle, three proverbs, with the genre given by those authors), never used to write the rules, train the model, or choose the weight and threshold. The system as defended answered none of them (0 of 5), and its model called all five riddles.
5. The model was then revised: it also reads three form features of a text (length, whether an answer line is recorded, whether it has a question mark), and when no genre rule matches a text, the model score alone is used. Run again, the model alone was correct on 4 of 5, and the deployed engine answered 4 and was correct on 3 (the folk song was not answered; the riddle was called a proverb). The test was saved in the system (December 7, 2026).
6. Under the stricter evaluation on the 22 entries, with the rules that use only keywords of recorded origin (item 2), the revised engine classified 20 of 22 correctly (90.9%) and gave no wrong answer (the other two were left Unclassified), the trained model alone 90.9% (two wrong answers), and the rules alone 36.4% (8 answers, all correct). With all 444 genre keywords (December 7, 2026), the figures were 86.4%, 90.9%, and 50.0%, and before the revision of the model, 59.1%, 72.7%, and 50.0%. The five published pieces were tested again after the rule change, with the same results.
7. A text from outside oral literature (a verse of the Agusan Manobo Bible) was passed through the whole pipeline. Before the revision it was marked Unclassified; the revised engine gives it Proverb with a final score of 0.364. This is reported as a limitation.
8. One of the five pieces (the proverb on the carabao) was entered on the Classification page as new text and classified without being saved: Proverb, rule score 25.0%, model score 36.2%, final score 36.2%, with the rule weight shown as 0 because no genre rule matched (Figure 17b; December 7, 2026).

**Where to see it:**
- System: Admin Panel › Evaluation History.
- Manuscript: Chapter 1, Statement of the Problem and Delimitation (pp. 4, 7–9); Chapter 3, Formulas 5 to 7 and Data Analysis (pp. 44–48, 71–75); Chapter 4, Tables 9 to 9d and Figure 17b (pp. 117–125); Chapter 5, Finding 7 and Recommendation 10 (pp. 134, 143–145).

**Status:** Removed from the required revisions by the examining committee on December 13, 2026. Before the removal, a separate test had been carried out on five published pieces.

**Limits (stated in the manuscript):**
- The hold-out test is small (one piece changes the accuracy by 20 percentage points), and the second run is not blind, because the model was revised after the first run. A blind test on new pieces whose genres are assigned by an expert is still needed.
- The answers of the revised engine have final scores close to the threshold (0.350 to 0.368), and a Bible verse also receives a genre, so every result still needs the review of an administrator.
- A further search of published studies (December 12 and 13, 2026) found no other Agusan Manobo piece of the four archive genres printed in full with the genre given by its author.

### Complete demonstration (former item 13)

**Issue:** The panel wants to upload a new recording and see its classification results.

**Resolution required:** Prepare a complete demonstration process involving audio upload, lyrics, classification, and results.

**Action taken:**
- Every step of the process exists and was tested separately: audio upload, manual lyrics, classification with score card, translation, and vocabulary detection.
- The result saved at upload is the same as the result of the Classification page (item 1).
- The full demonstration has not been carried out, because it creates a new entry in the live archive and needs a new recording with its lyrics.

**Where to see it:** Chapter 4, Audio and Transcription.

**Status:** Removed from the required revisions by the examining committee on December 13, 2026. The full demonstration was not carried out.

## Points in the panel's summary

| Point | Action taken | Status |
|---|---|---|
| Clearly demonstrate the contributions of the machine-learning model and the rule-based approach | Score card on every result (item 1). The evaluation compares the rules alone, the model alone, and the combined engine (Chapter 4, Table 9b) | Complied |
| Adding genre-specific keywords | See item 2 | Complied |
| More specific Manobo folk song classifications | Not done. The source study describes the five folk songs by theme, not by kind of song, so there are no subgenre labels to train or test on. Stated in Chapter 1, Delimitation, and Chapter 5, Recommendation 15 | Not yet complied |
| Phrase-level translation | Verified phrases are matched before single words (item 4) | Complied |
| Integrating existing Manobo dictionaries | Two dictionaries are integrated: the SIL Webonary Agusan Manobo dictionary (158 entries) and the Agusan Manobo dictionary of SIL Philippines (Gelacio et al., 2000; 4,950 entries, imported December 12, 2026). An importer for further dictionaries, with source and licence, is ready | Complied |
| Translation from Manobo to English, Bisaya, and Cebuano | The system translates between Agusan Manobo and English and between Agusan Manobo and Bisaya. "Bisaya" and "Binisaya" are recorded names of Cebuano (ISO 639-3: ceb) in the Glottolog catalogue of languages, so Bisaya and Cebuano are one target language. Chapter 3 explains this with the citation, and Chapter 1 writes "Bisaya (Cebuano)" | Complied |
| Source of the 7,355-word vocabulary | Identified: 7,355 is the number of features of the trained model (character sequences of three to five letters), not a count of Manobo words. The Dashboard and Chapter 4, Table 9 now say so | Complied |

## Testing of the revised system

Because the testing copy of the system shares the live database, every test either only read data, was refused before anything was written, or ran inside a database transaction that was undone. The number of rows in every affected table was compared before and after each run, and no archived record was changed by testing.

| Test suite | Tests run | Passed | Needs improvement | Failed |
|---|---|---|---|---|
| Requests to the running system | 45 | 43 | 2 | 0 |
| Database | 14 | 14 | 0 | 0 |
| Decision layer | 15 | 15 | 0 | 0 |
| Translation pipeline | 8 | 8 | 0 | 0 |
| Vocabulary extraction and duplicate detection | 14 | 14 | 0 | 0 |
| Lexicon import | 11 | 11 | 0 | 0 |
| Transcription provenance and error rates | 12 | 12 | 0 | 0 |
| **Total** | **119** | **117** | **2** | **0** |

The two items that need improvement are these:
- after logout, a copy of the session token made before logout remains valid until it expires;
- a word with several stored meanings is always translated with its first meaning.

Both are listed as recommendations in Chapter 5. The decision-layer and trainer tests were run again after the revision of the model on December 7, 2026. The request tests were also run again on December 7, 2026, against the revised system (evidence/final-20261207/test-api.txt): 43 passed, 2 need improvement (the same two), 0 failed, and no row in the database changed. For that run, the check of the final-score formula was updated to the revised rule, in which the rule weight is 0 when no genre rule matches (4 of the 22 entries); the earlier check assumed a weight of 0.5 in every case. After the rule keywords without a recorded origin were removed (item 2), the request tests were run again on December 12, 2026 (evidence/sourced-only-20261212/test-api.txt): 43 passed, 2 need improvement (the same two), 0 failed, and no row changed; the rule weight is now 0 for 7 of the 22 entries. A first run that day failed one test with HTTP 500 because a worker process of the development server had crashed; after a restart, the whole suite passed as above, and the first run is kept with the evidence.

## Certification

Prepared by:

Lorynz W. Dultra, Researcher — Date: ____________

Noted by:

Engr. Nancy P. Jacosalem, MIT, Adviser — Date: ____________

Approved by:

Mr. Bernie S. Balighot, MIT, Chairman, Examining Committee — Date: ____________

Mr. Jamel D. Pandiin, MIT, Member — Date: ____________

Mr. Jade G. Cuartero, MIT, Member — Date: ____________
