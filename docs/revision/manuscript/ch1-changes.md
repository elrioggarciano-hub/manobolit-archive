# Chapter 1 (Introduction): Revision Changes

Base document: Manuscript_Chapter_1-5_Final nagud.pdf (30 November 2026), the version defended on 1 December 2026. Page numbers are the printed page numbers of that PDF. Revision date: 6 December 2026.

## How to use this document

Each change gives its location, the current text (shortened), the revised text to paste into your Word file, and the minutes item it answers. Text marked **[TO VERIFY: …]** needs a decision or data from the proponents; all marks are listed at the end.

Chapter 1 was revised after Chapters 3 and 4, so that its problem statement, objectives, scope and definitions match what the revised system does and what was actually measured.

**The title is not changed.** The official title is "ManoboLit Archive: A Rule-Based Digital Classification and Retrieval System for Agusan Manobo Oral Literature and Folk Songs". The engine now combines rules with machine learning, and under the stricter evaluation the model alone is more accurate than the rules (Chapter 4, Table 9b). [TO VERIFY: decide with your adviser whether the title stays as it is, with the rules described as the explainable basis of the engine, or is changed (for example, "A Rule-Based and Machine-Learning…"). A title change needs the approval of the panel.]

## Minutes items answered in this chapter

| Minutes item | Where in Chapter 1 |
|---|---|
| 1 and 16. Separate test set; actual results | Changes 1.2, 1.5, 1.7 |
| 2 and 14. Rule score, model score, final score, abstention | Changes 1.3, 1.7 |
| 5, 6. Translation coverage; automatic translation | Changes 1.3, 1.4, 1.7 |
| 7–11. Vocabulary expansion and review | Changes 1.3, 1.4, 1.7 |
| 12–13. Audio and transcription | Changes 1.4, 1.5 |
| Summary: Bisaya and Cebuano | Change 1.3 |
| Summary: subgenres | Change 1.5 |

## Changes

### Change 1.1 — Background of the Study (p. 3), new paragraph after "Both the rules and the model learn from every newly verified entry."

**Answers:** general.

::: revised
At the final defense, the panel required that every classification show how it was reached, that the accuracy of the engine be reported with the data and the date of each test, that translation be automatic and report how much of the text it could translate, that the lexicon grow through the review of new words, and that new recordings be linked to the analysis through their transcriptions. The revised system responds to each of these requirements, and the evaluation distinguishes the results obtained on the archive itself from the stricter estimate obtained when the rules are not allowed to use words taken from the entry being tested.
:::

### Change 1.2 — Statement of the Problem, question 3 (p. 4)

**Location:** research question 3.

**Answers:** items 1 and 16.

**Current text:**

> 3. How accurately does the rule-based classification engine, supported by a trained model, assign genres and themes to new entries, and how much of their Manobo vocabulary can be validated against the SIL Webonary dictionary and the Agusan Manobo Bible?

**Why:** the study had no new labelled entries to test on, so it cannot answer how accurately the engine classifies new entries. The revised question asks what the data can answer, and the answer in Chapter 5 states the limitation.

::: revised
3. How accurately does the rule-based classification engine, supported by a trained model, assign genres to the verified archive entries when rule keywords taken only from the entry being tested are removed, and to published pieces that were not used to build the engine, how is each classification explained, and how much of the Manobo vocabulary can be validated and translated with the SIL Webonary dictionary, the archive lexicon, and the Agusan Manobo Bible?
:::

**Note:** the clause on published pieces was added on December 7, 2026, after the first hold-out test (five pieces from Diansig et al., 2024; Chapter 4, Table 9f).

### Change 1.3 — Objectives 1 and 3 (p. 6)

**Answers:** items 2, 5, 6, 7–11 and 14; summary point on Bisaya and Cebuano.

[TO VERIFY: confirm with your adviser that the specific objectives may be reworded after the final defense. If they may not, keep the original objectives and move the added features into the Scope of the Study (Change 1.4).]

::: revised
1. Design and develop a responsive web-based ManoboLit Archive system with modules for digital archiving, rule-based and machine-learning classification of genres and themes with a transparent score for every result, audio playback with full transcriptions, manual transcription of new recordings, multidimensional search and filtering, an analytics dashboard, and lexical validation, vocabulary review, and automatic translation from Agusan Manobo to English or Bisaya (Cebuano).

3. Develop a rule-based classification engine based on the taxonomies of Eugenio (1996) and Andres (1985), supported by a machine-learning model trained on the verified entries, evaluate it with records that state the data, date, and results of each test, and develop a lexical validation engine using Finite-State Affix Decomposition against the SIL Webonary Agusan Manobo Dictionary (ISO 639-3: msm) and the Agusan Manobo Bible.
:::

**Note:** the minutes list English, Bisaya, and Cebuano separately. "Bisaya" and "Binisaya" are recorded names of Cebuano (ISO 639-3: ceb) in the Glottolog catalogue of languages (Hammarström et al., n.d.), so the study treats them as one target language and writes "Bisaya (Cebuano)". The same explanation is given in Chapter 3 (Translation). Reference entry: see the Chapter 2 change document.

### Change 1.4 — Scope of the Study (pp. 8–9), replace the list

**Location:** the bulleted list after "The system includes the following:".

::: revised
- a classification engine that combines rules stored in the database with a machine-learning model trained on the verified entries, and shows the rule score, the model score, and the final score of every result, with the reason whenever it does not assign a genre;
- a keyword repository that records the language, provenance, and citation of every rule term, and highlights the matched terms in the text;
- lexical validation through finite-state affix decomposition against the SIL Webonary Agusan Manobo Dictionary, the Agusan Manobo dictionary of SIL Philippines (Gelacio et al., 2000), and the Agusan Manobo Bible;
- automatic translation from Agusan Manobo to English or Bisaya, which reports the share of words found in verified sources and lists the words with no equivalent;
- a vocabulary review queue in which new words found in the entries wait for an administrator's approval before they enter the lexicon, with duplicate detection and a lexicon dashboard;
- audio playback with the full transcription displayed, and manual transcription of new recordings with a record of how each transcription was produced;
- multidimensional search and filtering by genre, theme, keyword, and community location; and
- an analytics dashboard with frequency charts, a barangay distribution map, and CSV and JSON export, and an evaluation history of the classification engine with confusion matrices, precision, recall, and F1-scores.
:::

### Change 1.5 — Delimitation of the Study (p. 9), add a paragraph

**Location:** after "Line-by-line audio synchronization of transcriptions is not included."

**Answers:** items 1, 12, 13 and 16; summary point on subgenres.

::: revised
The classification engine is evaluated mainly on the 22 verified entries, which are also the data from which its rules were partly written, so the accuracy reported on them is an estimate on the archive and not an independent test. Pieces from outside the archive were tested only once, with five published pieces (Diansig et al., 2024), and the engine was changed after that test was first run; no set of new pieces labelled by an expert was available. Genres are classified at the level of Eugenio's (1996) categories (riddle, proverb, folktale, and folk song); subgenres of folk songs are not classified, because the source studies do not label them. Automatic speech recognition is not included, because no speech-recognition model exists for Agusan Manobo; new recordings are transcribed manually. The lexicon is expanded only with words approved by an administrator or taken from a published dictionary (Gelacio et al., 2000), and the system does not supply meanings for new words. [TO VERIFY: decisions Q3 (a blind test on new expert-labelled pieces) and Q5 (subgenres). Remove or revise the corresponding sentence if either is done.]
:::

### Change 1.6 — IPO description and Figure 1 (pp. 9–12)

**Location:** the PROCESS and OUTPUT sentences in "Scope and Delimitation" (p. 9) and in "Conceptual Framework" (pp. 10–11).

::: revised
The PROCESS consists of rule-based classification supported by a trained model, with a score card for every result; lexical validation, vocabulary review, and automatic translation; audio playback and manual transcription; search and filtering; the analytics dashboard; and the evaluation of the classification engine and of the software quality. The OUTPUT consists of a classified and searchable digital archive with an explanation and a score card for each classification, a reviewed lexicon with English and Bisaya translations, recordings with transcriptions, analytics reports, saved evaluation records, and exportable cultural heritage records.
:::

**Figure to update:** add "vocabulary review", "manual transcription", and "evaluation records" to Figure 1.

### Change 1.7 — Operational Definition of Terms (pp. 11–14)

**(a)** Replace the definitions of Abstention, Analytics Dashboard, and Machine-Learning Support Model:

::: revised
Abstention (Unclassified). This refers to the refusal of the system to assign a genre when the final score of the best genre is below the threshold of 0.35 or the text has fewer than three words. The entry is sent to an administrator for review, with the reason, instead of being labeled automatically.

Analytics Dashboard. It is the visual analytics component of the ManoboLit Archive, which shows genre and theme frequencies, a geographic map of the source barangays, the in-sample accuracy of the classification engine next to its stricter estimate, and export to CSV and JSON.

Machine-Learning Support Model. This refers to a logistic-regression classifier trained on the human-verified entries, either in Google Colab or automatically in the system with the same procedure, whose genre scores are combined with the rule scores.
:::

**(b)** Add these definitions in alphabetical order:

::: revised
Coverage (Translation). This refers to the share of the words of an input that the system translated with a verified phrase, a lexicon entry, or an affix decomposition. It shows how much of the text was found in verified sources, not whether the translation is correct.

Final Score. This refers to the weighted sum of the rule score and the machine-learning score of a genre (0.5 each). It is a blended score between 0 and 1, not a probability that the genre is correct.

In-Sample Evaluation. This refers to an evaluation on the same entries from which the rules or the model were built. Its results describe how well the engine fits the archive and are higher than what can be expected on new texts.

Keyword Repository. This refers to the list of all rule terms of the classification engine, each with its genre or theme, language, provenance, and citation.

Model Feature. This refers to one character sequence of three to five letters that the trained model uses to recognize a genre. The active model has 7,355 features; they are not a count of Manobo words.

Review Queue (Vocabulary). This refers to the list of words found in the archive entries that are not yet in the lexicon. A word in the queue is not used for translation until an administrator approves it with a meaning.

Score Card. This refers to the table shown with every classification that gives, for each genre, the rule score, the machine-learning score, their weighted contributions, and the final score, together with the threshold and any reason for abstaining.

Term-Held-Out Evaluation. This refers to the evaluation in which every rule keyword that occurs only in the entry being tested is removed before that entry is classified, so that the rules cannot use words taken from the test entry itself.

Transcription Provenance. This refers to the record of how a transcription was produced: copied from the source study, typed while listening to the recording, or drafted by speech recognition with or without review by a person.
:::

## Items to verify before submission

| Mark | Change | What is needed | Decision |
|---|---|---|---|
| Title | Start | Keep the title or request a change | Panel approval |
| Objectives | 1.3 | Whether the objectives may be reworded | Adviser |
| Independent test; subgenres | 1.5 | New expert-labelled pieces for a blind test (five published pieces were tested on December 7, 2026); subgenre labels | Q3, Q5 |
