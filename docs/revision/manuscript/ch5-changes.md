# Chapter 5 (Summary, Conclusions, and Recommendations): Revision Changes

Base document: Manuscript_Chapter_1-5_Final nagud.pdf (30 November 2026), the version defended on 1 December 2026. Page numbers are the printed page numbers of that PDF. Revision date: 7 December 2026.

## How to use this document

Each change gives its location, the current text (shortened), the revised text to paste into your Word file, and the minutes item it answers. Text marked **[TO VERIFY: …]** needs a decision or data from the proponents; all marks are listed at the end.

Chapter 5 must report only what Chapter 4 shows. Every figure below appears in a Chapter 4 table (Tables 9 to 11). If a Chapter 4 figure changes, for example after new pieces are tested (decision Q3), change it here too.

## Minutes items answered in this chapter

| Minutes item | Where in Chapter 5 |
|---|---|
| 1, 15, 16. Separate test set; evaluation report; actual results | Changes 5.2, 5.3, 5.5, 5.6 |
| 2, 14. Rule score, model score, final score; abstention | Changes 5.2, 5.4 |
| 3. Keyword list based on related literature | Change 5.6 (Recommendation 11) |
| 4. Model features ("7,355") | Change 5.2 |
| 5, 6. Translation coverage; automatic translation | Changes 5.2, 5.4, 5.6 |
| 7–11. Vocabulary expansion and review | Changes 5.2, 5.4, 5.6 |
| 12, 13. Audio and transcription | Changes 5.2, 5.6 |
| Summary: subgenres | Change 5.6 (Recommendation 15) |

## Changes

### Change 5.1 — Chapter introduction (p. 92)

**Current text:**

> This chapter presents the summary of findings, the conclusions, and the recommendations of the study, based on the community validation of the ManoboLit Archive System before the Provincial Tribal Council of Agusan del Sur and the review of the IT expert.

::: revised
This chapter presents the summary of findings, the conclusions, and the recommendations of the study, based on the community validation of the ManoboLit Archive System before the Provincial Tribal Council of Agusan del Sur, the review of the IT expert, and the evaluation and testing of the system after the final defense.
:::

### Change 5.2 — Summary of Findings, finding 6 (pp. 93–94), replace, and add findings 7 to 11

**Location:** finding 6 ("Review of the classification engine…") to the end of the numbered findings.

**Answers:** items 1, 2, 4, 5–14, 15 and 16.

**Why:** finding 6 reports 90.9% as the accuracy of the engine. That figure was obtained on the same 22 entries from which the rule keywords were partly written, without abstention, and the deployed engine abstains. Chapter 4 now reports it together with the stricter estimate.

::: revised
6. Review of the classification engine. The IT expert recommended removing answer labels and bracketed answers before classification and using the Manobo transcription as the main evidence, with the translations only as a weak support signal. The answers are now removed before classification; the translations are still scored together with the transcription. The engine combines rule-based pattern matching with a Logistic Regression model (Final Score = 0.5 × rule score + 0.5 × model score) and marks an entry Unclassified when the best final score is below 0.35 or the text has fewer than three words; when no genre rule matches, the model score alone is used. Since December 7, 2026, the model also reads three form features of the text: its length, whether it has an answer line, and whether it has a question mark. The answer text itself is still removed. Gemini only words the explanation and does not affect the result.

7. Accuracy of the classification engine. On the 22 verified entries, with the rule keywords scored on the same entries from which they were partly written, the rules alone, which since December 12, 2026 use only the 109 genre keywords with a recorded origin, reached 68.2%, the revised model alone 90.9%, and the deployed engine 95.5%, against a baseline of 36.4% for always answering Riddle. When every rule keyword that occurs only in the entry being tested was removed, the rules alone fell to 36.4%, answering 8 entries, all correctly, and the deployed engine to 90.9% (macro F1-score 0.936); the deployed engine answered 20 of the 22 entries, all correctly, and left one proverb and one folktale Unclassified. Under this estimate the model alone also reached 90.9%, with two folktales called folk songs, and the combined engine without abstention reached 95.5%. With all 444 genre keywords, before the unsourced keywords were removed, the deployed engine had reached 86.4% under the same estimate. Before the form features were added, the model alone reached 72.7% and the deployed engine 59.1% under the same estimate; part of the gain comes from the answer line that the archive records with every riddle. None of these figures comes from a separate test set. On five published pieces from outside the archive (Diansig et al., 2024), the engine as defended answered none, and its model called all five riddles; after the change, the model alone was correct on 4, and the deployed engine answered 4, of which 3 were correct. This second run is not a blind test, because the engine was changed after the first, and five pieces are too few to estimate accuracy. A verse of the Agusan Manobo Bible, which is not oral literature, also received a genre (Proverb, final score 0.364). The figure of 7,355 reported before the revision is the number of character-sequence features of the model, not a count of Manobo words.

8. Transparency of the classification. Every classification shows the rule score, the model score, their weighted contributions, and the final score of each genre, the matched rule keywords highlighted in the text, the threshold, and the reason whenever the engine does not assign a genre. For all 22 entries, the classification saved with the entry was identical to the result of the Classification page.

9. Translation. The translator works automatically as text is typed, from Agusan Manobo to English or Bisaya and from English or Bisaya to Agusan Manobo, using verified phrases first, then lexicon words, then affix decomposition. It reports the share of words found in verified sources and lists the words it could not translate; words suggested by the word-alignment model are marked as suggestions and are not counted as translated. Nine of the ten translation tests passed; a word with several stored meanings is always given its first meaning.

10. Lexicon and vocabulary. The original lexicon had 266 rows, representing 198 distinct Manobo forms. With 4,950 entries of the Agusan Manobo dictionary of SIL Philippines (Gelacio et al., 2000), the lexicon now has 5,216 rows, representing 5,148 distinct forms. The 22 entries contain 1,297 word tokens, of which 791 (61.0%) are covered by the lexicon, up from 524 (40.4%) before the import. Of the 406 distinct forms placed in the review queue, 119 are now in the lexicon and 287 remain unknown; none has been approved yet, because each needs a meaning from a speaker or a cited source.

11. Audio, transcription, and testing. No speech-recognition model exists for Agusan Manobo, so new recordings are transcribed manually and the system records how each transcription was produced; 21 archived recordings with human transcriptions are kept for measuring any future model. In the system tests, 117 of 119 tests passed and 2 need improvement, with no failure (Table 11).
:::

**Note:** the counts in finding 11 are the totals of Table 11 (45 + 14 + 15 + 8 + 14 + 11 + 12 = 119 tests; 2 needing improvement). If any suite is rerun with a different result, update both.

### Change 5.3 — Answers to the Statement of the Problem, answer 3 (pp. 94–95)

**Current text:**

> 3. Functionality of the classification system. Rulebased pattern matching, supported by a Logistic Regression model… reached an accuracy of 90.9%. Of the 1,240 Manobo words in the transcriptions, 59.3% were validated against SIL Webonary or the Agusan Manobo Bible (40.6% of the 515 distinct words)…

**Answers:** items 1, 15 and 16.

**Why:** the answer must match the revised research question 3 (Chapter 1, Change 1.2). The figures 1,240 words, 59.3%, 515 distinct words, and 40.6% cannot be reproduced from the present data or code: the vocabulary scan of the revised system counts 1,297 tokens with 40.4% covered by the lexicon. The two counts may use different rules (for example, whether titles and Bible words are included), so the old figures should not be kept unless their source is found.

::: revised
3. Functionality of the classification system. Rule-based pattern matching, supported by a Logistic Regression model trained on the verified entries, assigns the genre and theme labels, and every result shows its rule score, model score, and final score. On the 22 verified entries the deployed engine reached 95.5% when the rule keywords were scored on the same entries from which they were partly written; when the keywords taken only from the entry being tested were removed, it reached 90.9%, with every answer correct, and the model alone 90.9%. The rules use only the keywords whose origin is recorded. On five published pieces that were not used to build the engine, the revised engine answered four and was correct on three, but this test is small and was run again after the engine had been changed. These are estimates, not proof of accuracy on new texts. Of the 1,297 word tokens in the titles and transcriptions, 791 (61.0%) are covered by the lexicon built from SIL Webonary, the SIL Agusan Manobo dictionary (Gelacio et al., 2000), and the archive, and 287 distinct forms are still unknown. The IP leaders rated this objective Satisfied, and the riddle answers are removed before classification, as the IT expert recommended.
:::

[TO VERIFY: find how the 1,240-word and 59.3% figures were computed. If their source is found and still valid, report them next to the scan figures and explain the difference; otherwise use the revised text as it is.]

### Change 5.4 — Conclusions 6 and 7 (p. 96), replace, and add conclusions 8 to 10

**Answers:** items 1, 2, 5–11, 14, 15 and 16.

::: revised
6. Classifying riddles without first removing their answers overstates the accuracy of the engine, and the answers are now removed. The presence of an answer line, however, is now one of the form features of the model, so the way the archive records riddles again helps to classify them; a riddle recorded without its answer gets no help from it. Weighting the Manobo transcription above its translation (Recommendation 6) would make the classification more faithful to the original oral text.

7. The accuracy reported before the revision (90.9%) describes how well the engine fits the 22 entries from which its rules were partly written. Under the stricter term-held-out estimate, the revised deployed engine, with rules that use only keywords of recorded origin, is as accurate as the trained model alone (90.9%), and every answer it gives is correct: where the model would give a wrong genre, the engine leaves the entry to the administrator. Removing the keywords without a source made the rules answer fewer entries but stopped their wrong answers. The rules are therefore valuable mainly as the explainable, reviewable basis of each classification; a difference of one entry in 22 does not establish their contribution to accuracy, which needs a test on new expert-labelled pieces. The test on published pieces showed that the engine as defended could not classify a text that matches no rule. The revised engine answers such texts, but with final scores barely above the threshold, and the threshold no longer keeps a text that is not oral literature from receiving a genre, so every result still needs the review of an administrator.

8. Showing the rule score, the model score, and the final score of every genre, with the matched keywords and the reason for every Unclassified result, makes each classification checkable by an administrator, as the panel required.

9. Automatic translation is possible for the words and phrases already in verified sources, but the present lexicon covers only about two fifths of the words in the archive. The coverage figure and the list of untranslated words show how much of each translation can be trusted; the gap can only be closed by speakers.

10. Importing a published dictionary expanded the lexicon from 198 to 5,148 distinct forms and raised the coverage of the archive's words from 40.4% to 61.0%. The words that remain unknown depend on review: they cannot become lexicon entries until their meanings are confirmed.
:::

### Change 5.5 — Recommendations 4, 6, 7 and 8 (pp. 97–98), replace

**Recommendation 4. Why:** the system now records the dialect and the community of each lexicon form and links variant spellings, so the recommendation becomes a data task.

::: revised
4. Account for dialect variations. The system now records the dialect or community of each lexicon form and links variant spellings to their standard form. The proponents should fill in these fields with the elders for the forms in the lexicon, beginning with the spelling variants flagged in the review queue.

6. Complete the recommendations of the IT expert. Answer labels and bracketed answers are already removed before classifying, but the presence of an answer line is a feature of the model; its effect should be measured on riddles recorded without their answers. The engine should next score the Manobo transcription first, give the English and Bisaya translations a lower weight, and repeat the in-sample and term-held-out evaluations to measure the effect.

7. Retrain the model and repeat the evaluation regularly. Administrators should verify new entries through the review queue and retrain the model as the corpus grows. After each retraining, the saved evaluation should be repeated and the in-sample and term-held-out results reported together.

8. Keep the dashboard figures consistent. After each update of the archive, the administrator should check that the summary cards and the charts of the dashboard show the same totals, and that the accuracy shown on the dashboard is labelled with the evaluation it comes from.
:::

### Change 5.6 — New recommendations 10 to 17 (p. 98), add after Recommendation 9

**Answers:** items 1, 3, 5–13, 15 and 16; summary point on subgenres.

::: revised
10. Test the engine on new pieces. The first test used five published pieces (Diansig et al., 2024), which are too few and were used again after the engine was changed. Collect Agusan Manobo pieces that were never used to write the rules or train the model, have their genres assigned by an expert, and classify them with the saved settings, without changing the engine between runs, so that the accuracy of the engine on new texts can be reported.

11. Ground the keywords in the literature. The genre rules now use only keywords with a recorded origin, but only 15 of them come from the literature and none of the folktale keywords does. Record the source and page of more genre keywords and of the 460 theme keywords from Eugenio (1996), Andres (1985), and the source studies, restore a removed keyword only when its source is found, and test the keywords discovered from the archive on new pieces.

12. Review the vocabulary queue with speakers. Approve the 287 candidate forms that are still not in the lexicon only with a meaning confirmed by a speaker or a cited source, starting with the most frequent words and with the forms that also occur in the Agusan Manobo New Testament. Speakers should also check the meanings of the imported dictionary entries as they are used in the archive's texts.

13. Show all the meanings of a word. When a Manobo word has more than one stored meaning, the translator should show all of them and let the reader choose, instead of always using the first.

14. Measure speech recognition before using it. If a speech-recognition model becomes available for Agusan Manobo or a closely related Manobo variety, measure its word and character error rates on the 21 archived recordings before its drafts are offered to transcribers.

15. Classify folk-song subgenres. Once folk songs are labelled by kind (for example, lullabies and work songs) by an expert, extend the taxonomy and the engine to subgenres.

16. Strengthen session security. End the session on the server when an administrator logs out, so that a copied session token can no longer be used.

17. Choose the weight and threshold on new data. The selection procedure run on the 22 entries chose the present weight (0.5) and threshold (0.35). Because the final scores of the revised engine lie close together and a text that is not oral literature can pass the threshold, select them again on a separate part of new expert-labelled data, never on the pieces used to report the accuracy, and add a check that a text is oral literature before a genre is given.
:::

[TO VERIFY: decisions P7-1, P7-2, Q3 (a blind test on new expert-labelled pieces), Q5, Q6. If any of Recommendations 10 to 17 is carried out before submission, move it to the findings and report the result instead.]

## Items to verify before submission

| Mark | Change | What is needed | Decision |
|---|---|---|---|
| 1,240 words and 59.3% | 5.3 | Source of the old vocabulary figures, or drop them | — |
| Recommendations 10–17 | 5.6 | Which items are done before submission | P7-1, P7-2, Q3, Q5, Q6 |
| Test totals | 5.2 | Keep finding 11 equal to the totals of Table 11 | — |
