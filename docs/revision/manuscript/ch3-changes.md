# Chapter 3 (Methodology): Revision Changes

Base document: Manuscript_Chapter_1-5_Final nagud.pdf (30 November 2026), the version defended on 1 December 2026. Page numbers are the printed page numbers of that PDF. Revision date: 6 December 2026.

## How to use this document

Each change gives its location, the current text (shortened), the revised text to paste into your Word file, and the minutes item it answers. Minutes items are numbered as in the original minutes (F-TGN-004, items 1 to 16). On December 13, 2026, the examining committee removed items 1 and 13, and the minutes were renumbered 1 to 14; the comments in the tracked manuscript use the new numbers. "Summary" refers to the summary paragraph of the minutes.

All marks that needed a decision or data were resolved on December 12, 2026; the resolutions are listed at the end of this document.

Every number in the revised text was taken from the system or from the saved evaluation records on 4 to 6 December 2026. The evidence files are named in the notes, under docs/revision/evidence/ in the project folder.

## Minutes items answered in this chapter

| Minutes item | Where in Chapter 3 |
|---|---|
| 1. Separate test set; classification of a new entry (removed by the examining committee on December 13, 2026) | Changes 3.11, 3.20 |
| 2. Rule score, model score and final decision for every result | Changes 3.5, 3.6, 3.8 |
| 3. Keyword list per genre based on literature; highlighting | Changes 3.5, 3.6 |
| 4. Criteria and evidence for theme, genre and location | Changes 3.6, 3.10 |
| 5. Lexicon coverage; recomputed confidence; words with no equivalent | Change 3.12 |
| 6. Automatic translation while typing | Change 3.12 |
| 7–11. Vocabulary expansion, new-word detection, duplicates, admin queue, lexicon dashboard | Changes 3.3, 3.13 |
| 12–13. Audio linked to transcription; full demonstration (item 13 removed by the examining committee on December 13, 2026) | Changes 3.15, 3.21 |
| 14. Final-score formula and abstention | Changes 3.7, 3.8, 3.9 |
| 15. Evaluation report with confusion matrix, precision, recall, F1 | Change 3.20 |
| 16. Actual test results behind 72.7%, 77%, 90.9% and 0.79 | Changes 3.7, 3.20, 3.22 |
| Summary: translation to English, Bisaya and Cebuano | Change 3.12 |
| Summary: integrate existing Manobo dictionaries | Change 3.13 |

## Changes

### Change 3.1 — Software Process Model (p. 29), new closing paragraph

**Location:** end of "Software Process Model", after "…followed these steps to make sure everything was done correctly."

**Answers:** general (documents how the post-defense revision was carried out).

::: revised
After the final defense on December 1, 2026, the panel's resolutions, as recorded in the official minutes, were treated as a new set of requirements. The system went through one more pass of the same steps: the requirements were taken from the minutes, the affected modules were redesigned and implemented, and the whole system was tested again before the manuscript was revised. Changes to the database were made only by adding tables and columns through versioned migrations, so that no archived record was removed or overwritten.
:::

### Change 3.2 — Functional requirements (pp. 30–31), replace the list

**Location:** "User Requirements", "Functional Requirements", items 1 to 12.

**Answers:** items 2, 3, 4, 5, 6, 7–11, 12, 14 and 15.

**Why:** the list must describe what the revised system does. Items 1, 5, 9, 11 and 12 are unchanged; items 2, 3, 4, 6, 7, 8 and 10 are revised; items 13 to 15 are new.

::: revised
1. Provide a searchable digital archive. Store entries with complete metadata, audio, transcription, translations, and provenance. Search and filter by genre, theme, keyword, municipality, and barangay.
2. Perform rule-based genre classification supported by machine learning. Classify entries using rules based on Eugenio's (1996) taxonomy, combined with a trained model. For every result, show the rule score, the machine-learning score, and the final score of each genre, the formula that combines them, and the threshold. Mark an entry as Unclassified, with the reason, when the final score is below the threshold or the text is too short.
3. Perform thematic classification. Assign themes using rules based on Andres's (1985) framework, supported by the themes of the most similar verified entries, and show the evidence for each theme.
4. Explain each classification. Show the matched rule terms highlighted in the Manobo text and its translation, the learned words, the similar entries, the genre definition, and the basis of the location (named in the text, recorded with the entry, taken from the source, or not identified).
5. Validate Manobo language content. Validate each word through finite-state affix decomposition against the SIL Webonary dictionary and the Agusan Manobo Bible.
6. Provide automatic translation support. Translate Agusan Manobo to English or Bisaya (Cebuano) while the user types, matching verified phrases before single words. Show the share of words found in verified sources, a quality label, and the list of words with no equivalent.
7. Support audio playback and transcription. Play the archived recordings with their full transcriptions displayed, and keep the recording playing while browsing other pages. Support the manual transcription of a new recording and record how each transcription was produced.
8. Generate analytics and reports. Produce frequency charts, a barangay distribution map, and statistics. Report the evaluation of the classification engine with its date, data, confusion matrix, precision, recall, and F1-score.
9. Export archive records. Export cultural heritage records and reports as CSV and JSON.
10. Manage classification knowledge. Allow reviewers to manage rules, rule keywords with their source, lexicon, locations, and the trained model without changing the program.
11. Support user role management. Differentiate access privileges between administrators and general users.
12. Allow submission of new oral heritage entries. Accept new entries for automated classification, review, and storage.
13. Detect and review new vocabulary. Extract the words of new entries that are not yet in the lexicon into a review queue, flag possible duplicates and spelling variants, and add a word to the lexicon only after an administrator approves it with a meaning.
14. Keep evaluation records. Save every evaluation of the classification engine with its date, protocol, dataset version, and results, so that each reported figure can be traced to its source.
15. Record administrator actions. Keep an audit log of every change made by an administrator, with the date and the values before and after the change.
:::

### Change 3.3 — Non-functional requirement 6, Security (p. 33)

**Location:** "6. Security".

::: revised
6. Security. Protect archived data from unauthorized access through authentication and access control, and record every administrator change in an audit log.
:::

### Change 3.4 — System Requirements (p. 33), one sentence

**Location:** "The Google Gemini service is used only to word the explanation…"

**Current text:**

> The Google Gemini service is used only to word the explanation of a classification from the evidence that the system itself produced; it never decides the genre.

::: revised
When it is configured, the Google Gemini service is used only to word the explanation of a classification from the evidence that the system itself produced; it never decides the genre, and a fixed template is used when it is not available.
:::

**Verified:** the deployed system wrote its explanations with Gemini on December 7, 2026 (the result page shows "Written by AI" only for Gemini explanations; figures/fig17a-classification-summary.png).

### Change 3.5 — Rule-Based Classification Engine Design, first paragraph (p. 34)

**Location:** first paragraph under "Rule-Based Classification Engine Design".

**Answers:** items 2 and 3.

**Why:** the current text says the engine "averages" the two scores and gives no account of where the keywords come from. The panel asked for a keyword list per genre based on related literature (item 3).

::: revised
The ManoboLit Archive uses a rule-based classification engine to sort oral heritage entries into genres and themes. The genre rules come from Eugenio's (1996) taxonomy, and the theme rules from Andres's (1985) framework. The rules are stored in the ClassificationRule table, where reviewers can add, edit, or deactivate them, so no rule is written in the program code. Every keyword, phrase, and context clue of a rule is also kept as a separate record in a keyword repository (the RuleTerm table), with its language, its provenance (taken from the framework literature, discovered from verified entries, or added by an administrator), its citation, and notes. The repository shows, for each term, which rule profile uses it and how many verified entries of each genre contain it, so that a term taken from the archive itself can be told apart from a term taken from the literature. A machine-learning model trained on the human-verified entries supports the rules. The engine combines the rule score and the model score with fixed weights (Formula 7) and shows both scores with every result.

At the time of revision, the repository holds 904 terms (444 genre terms and 460 theme terms). For the four genres of the archive, a term is recorded as taken from the framework literature, with its source and page, only when every content word of the term occurs in the description of the genre given in Table A (Chapter 2); this holds for 15 terms. A term that occurs only in verified entries of its own genre is recorded as discovered from the entries; this holds for 94 terms. Since December 12, 2026, the production genre rules use only these 109 terms with a recorded origin: 21 for Folktale, 30 for Riddle, 35 for Proverb, and 23 for Folk Song. No folktale term is taken from the literature; the 21 folktale terms were discovered from the verified folktales. The other 335 genre terms (184 of the four genres and 151 of genres not represented in the archive) have no recorded source and were removed from the rules. They are not deleted: they stay in the repository, marked as not used by any rule, and a reviewer can restore a term when its source is found. Each change is recorded in the audit log, and the earlier rules were saved. The 460 theme terms of Andres's (1985) framework have no recorded source yet and remain in the theme rules. The provenance of a term is a record for the reviewer; it does not change the score.
:::

**Note:** of the 444 genre terms, 342 occur in none of the 22 archive texts, and 42 terms used in production occur only in verified entries of their own genre (evidence/phase3/rule-terms-summary.txt). The second figure is the reason for the term-held-out evaluation in Change 3.20.

### Change 3.6 — The eight processing steps (pp. 34–35), replace steps 5 and 8 and add a location step

**Location:** the numbered list "When a new oral heritage entry is processed, the engine follows eight steps".

**Answers:** items 2, 4 and 14.

**Why:** step 5 omits the minimum-text rule and the reasons for abstaining; step 8 omits the score card, the highlighting and the location. The list becomes nine steps; change "eight steps" to "nine steps" in the sentence before it.

::: revised
5. Combination and Decision. The rule score and the model score of each genre are combined with fixed weights into a final score (Formula 7); when no genre rule matches the text, the model score alone is used. The genre with the highest final score is accepted only if that score reaches the threshold and the text has at least three words; otherwise, the entry is marked Unclassified, with the reason, for review (Formula 8).

8. Location Identification. The location of the entry is taken, in order of priority, from a place named in the text, the location recorded with the entry, or the source citation. A place name counts only as a capitalized whole word found in the barangay list; a name shared by two places is treated as ambiguous and not used. When none applies, the location is reported as "Location Not Identified". The system never guesses a location.

9. Classification Output. The genre, themes, location and its basis, matched rule terms, similar entries, and validation status are stored in the Classification table together with the score card: the rule score, the model score, and the final score of every genre, the weights, the threshold, and any reason for abstaining. The matched rule terms are highlighted in the Manobo text and the translation, and the result is displayed with an explanation.
:::

### Change 3.7 — Formula 7 (p. 37), replace the sentence about the weight

**Location:** after Formula 7.

**Answers:** items 14 and 16.

**Current text:**

> The weight was fixed in advance and was not tuned on the test data.

**Why:** this sentence is not accurate. The weight 0.5 and the threshold 0.35 were set by the proponents and then checked on the same 22 entries that are used to evaluate the engine; no separate test data existed. The revised text says so and reports what a proper selection procedure chose.

::: revised
The weight w = 0.5 and the threshold τ = 0.35 (Formula 8) were set by the proponents before the revision and were checked on the same 22 verified entries that are used to evaluate the engine, because no separate labelled data existed. They were therefore not chosen on independent data. During the revision, the weight and the threshold were also selected by the procedure described in Data Analysis. Run once on the 22 entries with the revised model (Formulas 5 and 6 with the form features), it chose w = 0.5 and τ = 0.35 for the rule profile used in production, the same as the fixed values, which are therefore kept. With the stricter rule profile, which leaves out the terms found by reading the archive, it chose w = 0.3 and τ = 0.

When no genre rule matches a text, every genre receives the same rule probability (Formula 4 gives 1/4 to each of the four genres), so the rule part says nothing about the genre. With w = 0.5, however, it halves the model part, and no genre can reach τ = 0.35 unless its model probability is at least 0.45. Since December 7, 2026, the weight is therefore set to 0 in that case, and the model probability alone is compared with the threshold:

λ(d) = 0.5 if at least one genre rule matches d; otherwise λ(d) = 0.

The result then carries the warning "no rule evidence" (Formula 8). This change was made after the first hold-out test (see Data Analysis), in which the engine gave no genre to any of the five new pieces because none of them matched a genre rule; it is therefore not independent of that test.

The final score is a weighted blend of two scores between 0 and 1. It is not a calibrated probability that the genre is correct; how often the engine is correct is reported separately in Chapter 4.
:::

### Change 3.8 — Formula 8 (p. 37), revised decision rule

**Location:** Formula 8 and the sentence before it.

**Answers:** items 2 and 14.

::: revised
Formula 8. Decision with abstention. The genre with the highest final score is chosen only if that score reaches τ = 0.35 and the text of the entry has at least m = 3 words; otherwise, the entry is Unclassified and is sent to an administrator. The reason is shown with the result: "below the threshold", "too little text", or both.

ĝ = arg max_g S(g), if max_g S(g) ≥ τ and words(d) ≥ m; otherwise UNCLASSIFIED, where τ = 0.35 and m = 3.

The result also carries two warnings that do not change the decision: "no rule evidence" when no genre rule matched the text, and "rules and model disagree" when the genre with the highest rule score differs from the genre with the highest model score.
:::

**Note:** rewrite the equation in the Word equation editor in the same style as the current Formula 8. The minimum of three words is a policy value; it was not tuned.

### Change 3.9 — Paragraph after Formula 8 on the built-in models (p. 37)

**Location:** "When no model from Google Colab has been uploaded, the system uses its built-in learned models instead… the threshold is 0.27, and the top two genres must differ by at least 0.012."

**Answers:** item 14.

**Why:** the displayed and saved decision now always uses Formula 8, whichever model supplies the machine-learning score. The 0.27 and 0.012 values are no longer used for the decision.

::: revised
When no trained model is active, the machine-learning score in Formula 7 is the average of four models trained in the system on the same verified entries (Naive Bayes, word TF-IDF similarity, character n-gram similarity, and k-nearest neighbors). The decision rule (Formula 8) and its threshold stay the same, and the result is labelled so that the user knows that the built-in models supplied the machine-learning score.
:::

### Change 3.10 — Formulas 9 to 11, themes (pp. 37–38), new paragraph after Formula 11

**Location:** after "A theme found by both keeps its higher confidence, and at most six themes are shown."

**Answers:** item 4.

**Why:** when an archive entry is classified, the most similar verified entry is the entry itself, so its own verified themes are counted as evidence. Phase 7 test C8 found this for all 63 themes shown for the 22 archive entries.

::: revised
When an entry that is already in the archive is classified, its own verified record is among the similar entries of Formula 10, so its own themes support the result. The system discloses this with every theme to which it applies. The themes shown for archive entries are therefore a description of the archive, not evidence that the theme rules work on new texts. The similar-entry memory also contains 17 training texts besides the verified entries: 7 are copies of archive pieces, and 10 were written by the proponents to describe genres that the archive does not contain (3 myths, 2 legends, 2 folktales, 2 epics, and 1 chant). The 10 author-written texts are not field data; they are kept and labelled as author-written in the system, and they are not used by the trained genre model, which learns only from the 22 verified entries.
:::

### Change 3.11 — Table 1, worked example (p. 38), one sentence after the table

**Location:** after "…the entry would have been marked Unclassified and sent to an administrator."

**Answers:** item 2.

::: revised
The same quantities (the rule score, the model score, both weighted contributions, and the final score of each genre, with the threshold and any reason for abstaining) are displayed as a score card with every classification in the system, and they are stored with each saved classification.
:::

### Change 3.12 — Translation (p. 40), replace the section

**Location:** the whole "Translation" section.

**Answers:** items 5 and 6; summary point on English, Bisaya and Cebuano.

**Why:** the current section does not describe the automatic translation, the order of matching, the coverage and quality indicators, or the list of words with no equivalent, all of which the panel asked for.

::: revised
Translation

Translation runs automatically while the user types: one request is sent when the user stops typing for a short moment (400 milliseconds on the Translator page and 600 milliseconds on the Classification page and the entry form), and a newer request cancels an older one. Agusan Manobo is translated to English or to Bisaya (Cebuano, ISO 639-3 code ceb), and English or Bisaya to Agusan Manobo. The panel listed English, Bisaya, and Cebuano; in this study "Bisaya" and "Cebuano" are one target language, because "Bisaya" and "Binisaya" are recorded names of Cebuano (ISO 639-3: ceb) in the Glottolog catalogue of languages (Hammarström et al., n.d.).

Each input passes through the following steps, and each word is counted once:

1. Phrase matching. The longest verified phrase translations from the source studies are matched first, without overlap. Answer labels of riddles ("Answer: …", "Tubag: …") are removed from the stored phrases before matching, so that a riddle is translated without giving its answer away.
2. Word lookup. Each remaining word is looked up in the lexicon and the verified word list.
3. Affix decomposition. A word that is not listed is reduced to an SIL Webonary root by removing one known prefix or suffix (see Lexical Validation).
4. Learned suggestion. For Manobo and Bisaya, a word pair learned from the verified line pairs with IBM Model 1 (Brown et al., 1993), trained for 15 iterations of expectation-maximization, is shown when its probability is at least 0.5. A learned suggestion is marked as such and is not counted as translated.
5. Untranslated words. Every word that is still not translated is listed for manual review.

Formula 12a. Translation coverage. The share of the words of the input that were translated by a verified phrase, a lexicon entry, or an affix decomposition. Learned suggestions are not counted.

Coverage = (words translated in steps 1 to 3) / (number of words in the input)

The coverage is shown with a quality label: "Verified phrase" when the whole input matches one verified translation; "High coverage" when the coverage is at least 0.8; "Partial" from 0.5 to below 0.8; "Low" above 0 and below 0.5; and "No match" when no word was found. The label describes how much of the input was found in verified sources. It does not measure whether the translation is correct, and word-by-word output is labelled as a gloss that has not been checked for grammar or meaning in context.
:::

**Note:** Formula 12a is a new number placed after Formula 12, so the formulas after it keep their numbers. Renumber all formulas in order if your format requires it.

### Change 3.13 — New section after "Translation": Vocabulary Extraction and Review

**Location:** insert a new section between "Translation" (p. 40) and "Learning from New Entries".

**Answers:** items 7, 8, 9, 10 and 11; summary point on integrating existing Manobo dictionaries.

::: revised
Vocabulary Extraction and Review

The lexicon is expanded only through review. When an entry is created or edited, every word of its title and transcription is checked against the lexicon (Lexical Validation, states 1 to 4) and the verified word list. A word that is not found is added to a review queue (the PendingVocabulary table) with the number of times it occurs and the lines in which it occurs. It is never added to the lexicon automatically, and a word that is already in the queue is counted again rather than added twice.

For each queued word, the system shows possible duplicates without merging them: a spelling variant (for example, o and u written for the same sound), the same word with a known prefix or suffix, or a similar spelling (Formula 12b). It also shows whether the word occurs in the Agusan Manobo Bible.

Formula 12b. Spelling similarity. For two forms a and b of four or more letters, where lev(a, b) is the least number of single-letter insertions, deletions, and substitutions that turn a into b:

similarity(a, b) = 1 − lev(a, b) / max(|a|, |b|), and the pair is flagged when similarity(a, b) ≥ 0.8.

An administrator approves, edits, or rejects each queued word. Approval requires an English or Bisaya translation or a definition, and it is refused when the same spelling is already in the lexicon, unless the administrator marks it as a different meaning. The reviewer and the date are recorded, every decision is written to the audit log, and an approved word becomes a lexicon entry with the status "Approved".

Words from an existing dictionary or word list are brought in through the same queue. An import requires the identifier of the source, its citation, and its license or permission, which stay attached to every imported word, and the source's translations are shown to the reviewer as proposals. A lexicon dashboard shows the number of distinct forms, the original lexicon, the words added through review, the size of the queue, and the number of entries from each source. A published dictionary that has already been verified by its compilers can also be imported directly into the lexicon; its source is then recorded on every imported entry, and the import is written to the audit log.

At the time of revision, the lexicon holds 5,216 word rows, which represent 5,148 distinct Manobo forms. They are the 266 original rows (158 from SIL Webonary and 108 from the archive word list, representing 198 distinct forms) and 4,950 entries of the Agusan Manobo dictionary of SIL Philippines (Gelacio et al., 2000), each with its English meaning, imported on December 12, 2026. The review queue holds 406 candidate forms extracted from the 22 entries before the dictionary was imported; 119 of them are now found in the lexicon (103 directly and 16 as a dictionary root with a known affix), so 287 forms remain unknown. No queued word has yet been approved, because a meaning must come from a speaker or a cited source. The dictionary entries were taken from the online edition of the dictionary published by SIL Philippines on SIL Webonary. The dictionary remains the work of its authors and SIL Philippines; it is used in this study only for non-commercial academic research, every imported entry is marked with its source, and the dictionary is cited as Gelacio et al. (2000).
:::

### Change 3.14 — Learning from New Entries (pp. 40–41), add items 6 and 7

**Location:** the numbered list under "Learning from New Entries", after item 5.

**Answers:** items 8 and 1.

::: revised
6. The words of the entry that are not yet in the lexicon are added to the review queue (see Vocabulary Extraction and Review).
7. An entry can be verified only with a genre. A result marked Unclassified cannot be confirmed as a genre, and an unreviewed machine transcription cannot be verified, so neither can enter the training or evaluation data.
:::

### Change 3.15 — Audio Playback and Transcription Display (p. 41), replace the section

**Location:** the whole section.

**Answers:** items 12 and 13.

**Why:** the panel asked that uploaded audio be linked to the analysis through transcription or manual lyrics. No speech-recognition model exists for Agusan Manobo, so the methodology must say how a new recording becomes text.

::: revised
Audio, Transcription, and Display

Each entry with a recording has an audio player, and its complete Manobo transcription is displayed beside it with the English and Bisaya translations. A persistent player keeps the recording playing while the user browses other pages. Line-by-line synchronization of the transcription with the recording is not included.

A new recording becomes text through manual transcription. The entry editor provides a transcription player with three-second skips, playback at 0.5, 0.75, and 1 times the normal speed, and keyboard shortcuts that work while typing. Each transcription records how it was produced: copied from the source study or document; typed by a person while listening to the recording; a speech-recognition draft corrected by a person who listened to the recording; or a speech-recognition draft not yet reviewed. The name of the person and the date are required when a person listened to the recording. The transcription and its translation are then classified and translated like any other entry. A recording can also be played on the Classification page next to the text box without being uploaded.

Automatic speech recognition is not used. The Massively Multilingual Speech (MMS) project of Meta lists Agusan Manobo (msm) for language identification only, with no speech-recognition model (Pratap et al., 2024). The system has an optional, switched-off connection for a speech-recognition service, and its output can only be stored as a draft that a person must review before the entry can be verified. A candidate model for a related Manobo variety would first have to be measured on the 21 archived recordings with word and character error rates.
:::

### Change 3.16 — Figure 4 description (pp. 43–44)

**Location:** the paragraph under Figure 4.

**Answers:** items 2 and 14.

::: revised
Figure 4 describes the process followed to classify a literature entry written in Manobo and English. The entry is cleaned and scored by the genre rules and by the trained model at the same time; the model reads the character sequences and the form of the text. The two scores are combined with fixed weights into a final score, and when no genre rule matches, the model score alone is used; if the final score reaches 0.35 and the text has at least three words, the genre is assigned, and the themes, the location, and the lexical validation follow. Otherwise, the entry is flagged as Unclassified, with the reason, for manual administrator review. In both cases, the result is saved to the database with its score card and explanation.
:::

**Figure to update:** add the minimum-text check, the location step, and "save with score card" to the diagram.

### Change 3.17 — Figure 5 description, the database (pp. 44–45)

**Location:** the caption of Figure 5 and the paragraph under it.

**Caption (revised):** Figure 5. Entity Relationship Diagram (ERD) of the ManoboLit Archive System (PostgreSQL Database on Supabase)

**Answers:** items 3, 10, 11 and 15.

::: revised
Figure 5 illustrates the database structure of the ManoboLit Archive System. The database is a PostgreSQL database hosted on Supabase, so the tables in Figure 5 are the actual tables of the deployed system; they are defined in the Prisma schema of the system and changed only through database migrations. LiteratureEntry stores the literary works with their metadata, audio, full transcription, and provenance, including how each transcription was produced. Classification keeps every classification result with its score card, and ClassificationReview keeps each decision of a reviewer; both are linked to an entry. ClassificationRule and CategoryDefinition hold the genre and theme rules and definitions of Eugenio (1996) and Andres (1985), and RuleTerm holds each rule keyword with its language, provenance, and citation. LexiconEntry holds the dictionary words with their source and verification status, PendingVocabulary holds the words waiting for review, and BibleVerse holds the Agusan Manobo Bible used in lexical validation. ParallelTranslation holds the verified line translations. TrainingCorpusDocument holds the verified texts used for training, MLModelRegistry holds the trained models, and BarangayLocation holds the coordinates used in the distribution map. DatasetVersion, EvaluationRun, and EvaluationResult keep every evaluation of the classification engine with the exact data it used, and AuditLog records every change made by an administrator. Because these tables are edited through the administrator panel, the classification knowledge lives in the database and not in the program code.
:::

**Figure to update:** redraw the entity relationship diagram with the six added tables (RuleTerm, PendingVocabulary, AuditLog, DatasetVersion, EvaluationRun, EvaluationResult) and the new columns (LexiconEntry verification fields; LiteratureEntry transcription source, transcriber, date and notes; Classification score card).

### Change 3.18 — Figure 9 and Figure 10 descriptions (pp. 49–50)

**Location:** the paragraphs under Figures 9 and 10.

**Answers:** items 2 and 16.

::: revised
Figure 9 shows the page of an entry. It contains the audio player, the Manobo transcription displayed beside the recording, the genre and themes with the narrator and source, the classification analysis with its final score and the rule and machine-learning scores that make it up, the "Why this genre?" explanation, the recording metadata, and the location of the source barangay on the map.

Figure 10 shows the research dashboard. It summarizes the archive by genre according to Eugenio (1996) and by theme according to Andres (1985), maps the source barangays, and exports the cultural heritage records as CSV and JSON. It also shows the leave-one-out figures recorded when the active model was trained, labelled as in-sample figures, next to the stricter estimate from the saved evaluation records (Chapter 4).
:::

**Figures to update:** replace Figures 9 and 10 with current screenshots. Revised screens are in docs/revision/evidence/minutes-fixes/ (dashboard-labels.png, entry-final-score.png).

### Change 3.19 — Implementation (p. 51), add two sentences

**Location:** end of the "Implementation" paragraph.

**Answers:** general (data provenance).

::: revised
The 22 transcriptions of the archive were taken from the transcriptions printed in the two source studies (Catipay & Curato, 2024; Maravilla, 2024): every sequence of four words in each of the 22 transcriptions occurs in the text of these studies. The recording locations follow Maravilla (2024, p. 36): the first folk song was recorded at Sitio Dam, Barangay Tudela, and the other four at Sta. Maria, Trento. Three songs had been entered at Tudela; their locations were corrected on December 12, 2026, and the correction is recorded in the audit log.
:::

### Change 3.20 — Data Analysis (pp. 54–55), replace the paragraph on classification accuracy and Formula 14

**Location:** from "The accuracy of the classification engine is measured with leave-one-out cross-validation…" to Formula 14. Keep the paragraph on thematic analysis that follows.

**Answers:** items 1, 15 and 16.

**Why:** the current text says that no entry is judged by a model that has already seen it. That is true for the machine-learning model, but the rule keywords were partly written while reading the same 22 entries, and the weight and threshold were checked on them. The panel asked for a separate test set and for the actual results behind each reported figure.

::: revised
The classification engine was evaluated on the 22 verified entries, the only labelled data available: 8 riddles, 5 proverbs, 4 folktales, and 5 folk songs. Because the rule keywords were partly written while reading these entries, and the weight and the threshold were checked on them, an ordinary leave-one-out test would overstate the accuracy of the rules. The evaluation therefore used three safeguards.

1. Nested leave-one-out cross-validation. Each entry in turn is held out, and the model is trained on the other 21. When the weight and the threshold are selected, they are selected inside each fold using only the other 21 entries: the weight w from 0 to 1 in steps of 0.1 by the highest macro F1-score, and the threshold τ from 0 to 0.7 in steps of 0.05 by the lowest risk, where risk = (errors + c × abstentions) / n with an abstention cost c = 0.5.
2. Term-held-out rules. In each fold, every rule keyword that occurs only in the held-out entry is removed before that entry is scored, because such a keyword could not exist for a text the rule authors had never read.
3. Frozen and saved records. The list of entries, their labels, and a fingerprint of their content are frozen before each run, and every run is saved in the system with its date, protocol, dataset version, results, confusion matrix, and the prediction for every entry, so that each reported figure can be traced and reproduced.

Six systems were compared: the majority class, the rules alone, the machine-learning model alone, the combined engine with the fixed values (w = 0.5, τ = 0.35), the combined engine with the values selected inside the folds, and the combined engine without abstention. An abstention (Unclassified) counts as an error.

Formula 14. Classification metrics. For each genre g, with TP, FP, and FN as the true positives, false positives, and false negatives, and n as the number of entries:

Accuracy = (number of entries whose predicted genre equals the verified genre) / n

Precision(g) = TP(g) / (TP(g) + FP(g)); Recall(g) = TP(g) / (TP(g) + FN(g)); F1(g) = 2 × Precision(g) × Recall(g) / (Precision(g) + Recall(g))

The macro average is the mean over the genres, and the weighted average weights each genre by its number of entries. Coverage is the share of entries for which the engine gave a genre, and accuracy on answered entries is the share of those answers that are correct.

None of these figures is an independent test, because the 22 entries are also the data from which the rules were written. An independent test requires new oral literature pieces whose genres are assigned by an expert and which were never used to write the rules or to train the model. The system includes a hold-out test procedure for such pieces: it trains on all verified entries, tests only on the new pieces, rejects a piece whose genre has no training examples, which has no text, or whose text is nearly the same as an archived entry (Jaccard similarity of their character 5-grams of 0.8 or more), and records a fingerprint of the test file.

The first hold-out test used five pieces printed in a journal article by Diansig, Quijano, Valdez, and Monteza (2024), with the genre given by those authors: one folk song (printed in excerpts), one riddle, and three proverbs. None of them was used to write the rules, to train the model, or to choose the weight and the threshold, and none is nearly the same as an archived entry. The epic and the poem printed in the same article were left out, because the archive has no entries of those genres. The test has three limits. First, it has only five pieces, so one piece changes the accuracy by 20 percentage points. Second, the article does not state the Manobo variety of the song and the riddle, which may differ from the Agusan Manobo of the archive. Third, the test was first run on December 7, 2026, before the form features (Formulas 5 and 6) and the zero rule weight when no rule matches (Formula 7) were added, and was run again after them; both results are reported in Chapter 4, but the second is no longer a blind test. A test on new pieces whose genres are assigned by an expert is still needed.

Two threats to validity are reported with the results. First, the sample is small, so one entry changes the accuracy by 4.5 percentage points. Second, genre and source are confounded: all five folk songs come from Maravilla (2024) and all other entries from Catipay and Curato (2024), so the model may recognize the style of a source rather than the genre, and a test that holds out one source at a time is not possible.
:::

**Note:** typeset the formulas with the equation editor. The figures for each system are given in the Chapter 4 changes. Evidence: evidence/form-features-20261207/nested-cv-results.txt (revised model; evidence/phase3/ holds the earlier runs), evidence/holdout/ (hold-out file and results before and after the change), and the Evaluation History page of the admin panel.

### Change 3.21 — Testing (pp. 58–62)

**Location:** "Levels of Testing" and Table 2.

**Answers:** items 1, 13 and 16.

**(a)** Add these items to the list of modules under "Unit Testing":

::: revised
- Translation pipeline, coverage, and quality labels
- Vocabulary extraction, duplicate detection, and lexicon import
- Transcription provenance and word and character error rates
- Evaluation metrics and the nested selection of the weight and threshold
:::

**(b)** Add this item to the scenarios under "Integration Testing":

::: revised
- Saving an entry and confirming that the classification stored with it is the same as the result of the Classification page for the same text
:::

**(c)** Add a new level after "Integration Testing":

::: revised
Database Testing

Saving, retrieving, linking, and deleting records, duplicate prevention, vocabulary approval and rejection, evaluation records, and the audit log are tested against the live database inside transactions that are always rolled back, and the number of rows in every affected table is compared before and after each run, so that testing never changes the archive.
:::

**(d)** Replace "Classification Accuracy Testing":

::: revised
Classification Accuracy Testing

The classification engine is evaluated with nested leave-one-out cross-validation and term-held-out rules on the verified archive (Formula 14), comparing the majority class, the rules alone, the trained model alone, and the combined engine. Every run is saved and must reproduce the same figures when it is run again. A hold-out test on labelled pieces from outside the archive is run whenever such pieces are available; the first used five published pieces (Diansig et al., 2024).
:::

**(e)** Replace the first and last rows of Table 2:

| Quality Characteristic | Acceptance Criterion |
|---|---|
| Functional Suitability | All functional requirements work with no critical defect; every evaluation is saved and reproducible; the evaluation reports the combined engine against the rules alone and the model alone |
| Reliability | The same entry receives the same classification in repeated tests, and the classification saved with an entry equals the result of the Classification page |

**Why (e):** the current criterion "the combined engine is more accurate than the rules alone" was met only on in-sample figures. Under the term-held-out evaluation of the revised engine with sourced keywords only, the combined engine as deployed (90.9%, with no wrong answer and two entries left Unclassified) is more accurate than the rules alone (36.4%) and as accurate as the model alone (90.9%, with two wrong answers); Chapter 4 must report all three.

### Change 3.22 — Deployment (p. 63), one sentence

**Location:** "To ensure data security and continuous operation, database changes are applied through versioned migrations…"

::: revised
To ensure data security and continuous operation, database changes are applied through versioned migrations that only add tables and columns, every administrator change is recorded in the audit log, and the full archive can be exported to CSV and JSON as a backup copy.
:::

### Change 3.23 — Formulas 5 and 6, form features of the text (pp. 35–37)

**Answers:** items 1 and 14.

**Why:** in the first hold-out test (Change 3.20), the model that reads only character sequences called all five new pieces riddles. Since December 7, 2026, the model also reads three features of the form of a text. The active model was retrained with them in the system; the Colab notebook still trains the model without them.

**(a)** Step 4 of the processing steps. **Location:** "4. Machine-Learning Support. The model trained in Google Colab gives its own probability for each genre (Formulas 5 and 6)."

::: revised
4. Machine-Learning Support. The trained model gives its own probability for each genre from the character sequences and the form of the text (Formulas 5 and 6).
:::

**(b)** Formula 6, first sentence. **Location:** "Each genre has a weight vector θ and a bias b, learned in Google Colab from the verified entries (C = 1.0, balanced class weights)."

::: revised
Each genre has a weight vector θ and a bias b, learned from the verified entries (C = 1.0, balanced class weights), in Google Colab or in the system with the same procedure.
:::

**(c)** New paragraphs after Formula 6, before Formula 7.

::: revised
Form features. Besides the character sequences of Formula 5, the model reads three features of the form of the entry. The first is its length, l(d) = min(1, ln(1 + words(d)) / ln(501)), where words(d) is the number of words in the Manobo text, or in the translation when there is no Manobo text. The second, a(d), equals 1 when the transcription or the translation has an answer line ("Answer:" or "Tubag:"), and 0 otherwise. The third, q(d), equals 1 when the text has a question mark, and 0 otherwise. The three values are added to the end of the scaled vector of Formula 5, and Formula 6 is applied to the longer vector:

x_d = (w_d / ‖w_d‖₂, l(d), a(d), q(d))

The features are taken from the original text, before the cleaning of step 1 removes the answer lines. Among the 22 verified entries, all 8 riddles are recorded with an answer line and no other entry has one; the riddles have 4 to 12 words, the proverbs 8 to 25, the folktales 67 to 165, and the folk songs 97 to 162. The answer feature therefore reflects a practice of the archive, which records the answer of each riddle: a riddle recorded without its answer gets no help from it. The features were added after the first hold-out test had been run, so that test is no longer blind (see Data Analysis).
:::

**Note:** typeset l(d) and the vector x_d with the equation editor. Code: lib/classification/formFeatures.ts; the trained model stores the three features as a vectorizer named "form", and the system checks on upload that the model reproduces its own probabilities.

## Resolution of the items to verify (December 12, 2026)

| Mark | Change | Resolution |
|---|---|---|
| Keyword citations | 3.5 | 15 genre terms from the literature and 94 discovered from entries (December 7, 2026); the other 335 genre terms removed from the production rules and kept in the repository (December 12, 2026). Theme terms (460): sources to be recorded (Recommendation 11) |
| Weight and threshold | 3.7 | The selection on the revised model chose w = 0.5 and τ = 0.35, the fixed values (December 7 and 12, 2026) |
| Author-written training texts | 3.10 | 17 training texts: 7 copies of archive pieces and 10 author-written texts of genres absent from the archive; kept and labelled, not used by the trained genre model |
| Dictionary sources | 3.13 | SIL Webonary (158 entries) and the SIL Philippines dictionary from Webonary (Gelacio et al., 2000; 4,950 entries), used for non-commercial academic research with attribution |
| MMS reference | 3.15 | Pratap et al. (2024) is in the reference list |
| Speech recognition | 3.15 | No model tested; Recommendation 14 |
| Transcription source; song locations | 3.19 | Transcriptions taken from the source studies (verified word by word); locations corrected to Maravilla (2024, p. 36) |
| Hold-out test | 3.20 | Five published pieces tested (Diansig et al., 2024); a blind test on new expert-labelled pieces remains a limit (Recommendation 10) |
