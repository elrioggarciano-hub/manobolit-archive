# Chapter 2 (Review of Related Literature, Studies, and Systems): Revision Changes

Base document: Manuscript_Chapter_1-5_Final nagud.pdf (30 November 2026), the version defended on 1 December 2026. Page numbers are the printed page numbers of that PDF. Revision date: 6 December 2026.

## How to use this document

Each change gives its location, the revised text to paste into your Word file, and the minutes item it answers. Text marked **[TO VERIFY: …]** needs a decision or data from the proponents; all marks are listed at the end.

**New references.** The change documents cite nine works that were not in the reference list. They were merged into the reference list in alphabetical order on December 12, 2026 (MANOBOLIT_REFERENCE_REVISED_v3), with APA 7 italics, so the manuscript no longer has a separate "References Added in the Revision" section. Their publication details were checked on December 7, 2026 against Crossref (the DOI registry) and the official JMLR citation records, and are given below in APA 7 style, ready to add to the reference list. Read at least the abstract of each before citing it, so that you can answer questions about it.

| Reference | Used for |
|---|---|
| Cawley, G. C., & Talbot, N. L. C. (2010). On over-fitting in model selection and subsequent selection bias in performance evaluation. *Journal of Machine Learning Research, 11*(70), 2079–2107. http://jmlr.org/papers/v11/cawley10a.html | Selecting settings on the evaluation data inflates the results |
| Diansig, J. P., Quijano, G. M., Valdez, R. G. B., & Monteza, A. M. M. (2024). Delving into the Manobo tribe's literary pieces and culture. *Leksika: Jurnal Bahasa, Sastra dan Pengajarannya, 18*(2), 81–94. https://doi.org/10.30595/lks.v18i2.22868 | Source of the five pieces of the first hold-out test (Chapters 3 and 4) |
| Hammarström, H., Forkel, R., Haspelmath, M., & Bank, S. (Eds.). (n.d.). Cebuano (cebu1242). In *Glottolog 5.4*. Retrieved December 7, 2026, from https://glottolog.org/resource/languoid/id/cebu1242 | Bisaya is another name of Cebuano (Chapters 1 and 3) |
| Kaufman, S., Rosset, S., Perlich, C., & Stitelman, O. (2012). Leakage in data mining: Formulation, detection, and avoidance. *ACM Transactions on Knowledge Discovery from Data, 6*(4), Article 15. https://doi.org/10.1145/2382577.2382579 | Information leakage |
| Levenshtein, V. I. (1966). Binary codes capable of correcting deletions, insertions, and reversals. *Soviet Physics Doklady, 10*(8), 707–710. | Spelling similarity for duplicate detection |
| Niculescu-Mizil, A., & Caruana, R. (2005). Predicting good probabilities with supervised learning. In *Proceedings of the 22nd International Conference on Machine Learning* (pp. 625–632). Association for Computing Machinery. https://doi.org/10.1145/1102351.1102430 | Scores are not calibrated probabilities |
| Pratap, V., Tjandra, A., Shi, B., Tomasello, P., Babu, A., Kundu, S., Elkahky, A., Ni, Z., Vyas, A., Fazel-Zarandi, M., Baevski, A., Adi, Y., Zhang, X., Hsu, W.-N., Conneau, A., & Auli, M. (2024). Scaling speech technology to 1,000+ languages. *Journal of Machine Learning Research, 25*(97), 1–52. http://jmlr.org/papers/v25/23-1318.html | Speech recognition coverage (MMS) |
| Sokolova, M., & Lapalme, G. (2009). A systematic analysis of performance measures for classification tasks. *Information Processing & Management, 45*(4), 427–437. https://doi.org/10.1016/j.ipm.2009.03.002 | Precision, recall, F1, macro averaging |
| Varma, S., & Simon, R. (2006). Bias in error estimation when using cross-validation for model selection. *BMC Bioinformatics, 7*, Article 91. https://doi.org/10.1186/1471-2105-7-91 | Nested cross-validation |

Note. Diansig et al. (2024) was checked against Crossref and the article itself (running head: Leksika Vol. 18, No. 2 (2024) 81–94). Levenshtein (1966) is the English translation of a 1965 Russian article; it has no DOI. Kaufman et al. also published a shorter conference version in 2011; the 2012 journal article above is the one cited. On December 12, 2026 a tenth work was added to the reference list, the dictionary whose 4,950 entries were imported into the lexicon: Gelacio, T. E., Lee, J. K. L., & Schumacher, R. L. (2000). *Manobo dictionary of Manobo as spoken in the Agusan river valley and the Diwata mountain range*. Summer Institute of Linguistics. Its details were taken from the Glottolog bibliography record (Manila, xii + 208 pages); one library record gives Urios College, Butuan City, as the publisher.

## Minutes items answered in this chapter

| Minutes item | Where in Chapter 2 |
|---|---|
| 1, 15, 16. Separate test set; evaluation report; actual results | Change 2.4 |
| 2, 14. Rule score, model score, final score; abstention | Changes 2.2, 2.3 |
| 3. Keyword list per genre based on related literature | Change 2.1 |
| 5. Translation coverage and words with no equivalent | Change 2.5 |
| 7–11. Vocabulary expansion, duplicates, review | Change 2.6 |
| 12–13. Audio and transcription | Change 2.7 |
| Summary: subgenres | Change 2.1 |

## Changes

### Change 2.1 — Eugenio's Taxonomy (pp. 15–16), new paragraphs after "…reviewers can add or correct rules without changing the program."

**Answers:** item 3; summary point on subgenres.

**Why:** the panel asked for a keyword list per genre based on related literature. At present none of the 904 rule terms has a recorded literature source, and 342 of the 444 genre terms occur in none of the archive texts. The literature basis of each genre must be written from the sources themselves; it cannot be supplied by the system. The paragraph and table below are a frame for the proponents to complete.

::: revised
For the rules to rest on the literature rather than on the archive, the markers of each genre are taken from the descriptions of the genre in the literature. The two source studies of the archive, which are anchored on Eugenio's classification of Philippine folk literature, describe the four genres as summarized in Table A. The classification engine uses two kinds of markers that follow from these descriptions: the form of the text, which the trained model reads (Chapter 3, Formulas 5 and 6), and genre terms in the rule base. The keyword repository of the system has a field for the source and page of each rule term and can mark a term as discovered from the verified entries; the note to Table A gives how many terms are cited.
:::

| Genre | Defining features in the literature | Source and page | Markers used by the system |
|---|---|---|---|
| Riddle | A puzzle or question designed to challenge a person's thinking, with clever wording, hidden meanings, or wordplay that makes the answer less obvious; typically short. In the source study, each riddle is recorded with its answer. | Catipay and Curato (2024), pp. 43–45 | Form: short text; recorded answer line; question mark. Rule terms: "what is it", "what am I", "puzzle form", "wordplay", "question and answer" |
| Proverb | A short, commonly known saying that expresses a general truth, a piece of wisdom, or practical advice; often metaphorical; passed down through generations and used to offer guidance and teach lessons. | Catipay and Curato (2024), pp. 45–46, 55 | Form: short text with no answer line. Rule terms: "as the elders say", "it is said", "it is better to", "traditional saying", "moral instruction" |
| Folktale | An oral story passed down through generations that often explains the origins of the world, natural events, and social values; a traditional story that entertains while educating, often with characters who undergo transformation or face challenges. | Catipay and Curato (2024), pp. 47, 55 | Form: long text. Rule terms: "once upon a time", "a long time ago", "long ago in a village", "moral lesson" |
| Folk song | A traditional song transmitted orally within the Manobo community, with music and lyrics, performed during communal gatherings, rituals, ceremonies, celebrations, and daily activities; its themes include love and courtship, family life, nature, historical struggles, and social protest. | Maravilla (2024), pp. 10, 43 | Form: long text. Rule terms: "chorus", "refrain", "verse", "melody", "communal singing", "repetitive lines" |

::: revised
Note. The descriptions and page numbers are those of the two source studies. None of the rule terms in the last column occurs in the 22 archive texts: they describe the form of a piece in English, while the archive texts are Manobo transcriptions with plain translations. In the archive, the genres are separated mainly by the form markers, which the trained model reads (Chapter 4). In the keyword repository, 15 genre terms of the four genres are recorded with a source and page from this table (5 riddle, 6 proverb, and 4 folk song terms), because every content word of the term occurs in the cited description; examples are "wordplay" and "question and answer" (Catipay and Curato, 2024, pp. 43–44) and "lyric" and "music" (Maravilla, 2024, p. 10). No folktale term met this test. Another 94 terms, which occur only in verified entries of their own genre, are marked as discovered from the entries, and the remaining 184 terms of the four genres have no recorded source (as of December 7, 2026). These records describe where a term comes from; they do not change how the engine scores a text.
:::

::: revised
Eugenio's framework, as summarized by Maravilla (2024, p. 6), also has sub-categories of songs, such as children's songs, love songs, and work songs. The present study classifies folk songs as a single genre, because the five songs of Maravilla (2024) are described by theme and not by kind of song, so no subgenre labels exist to train or test on.
:::

### Change 2.2 — Hybrid Rule-Based and Machine-Learning Classification (pp. 19–20)

**(a)** Replace "A common approach averages the probability that each classifier gives to each class." with:

::: revised
A common approach takes a weighted average of the scores that each classifier gives to each class, so that the contribution of each classifier is visible in the result.
:::

**(b)** Add at the end of the paragraph that ends "…so the vocabulary and weights are stored in the model file, not in the program.":

::: revised
The same training procedure is also implemented in the system itself, so that the model can be retrained automatically when new entries are verified. The system's trainer was checked against the notebook and gave the same leave-one-out results, and a retrained model is used only if the system reproduces its stored test predictions and it is more accurate than always choosing the most common genre.
:::

**(c)** New paragraph after (b):

**Answers:** items 2 and 14.

::: revised
A score produced by a classifier, or by a weighted combination of classifiers, is not necessarily a calibrated probability: a score of 0.8 does not mean that 80 percent of such answers are correct (Niculescu-Mizil & Caruana, 2005). The ManoboLit Archive therefore calls the combined value a final score, shows the rule score and the machine-learning score from which it is computed, and reports how often its answers are correct from a separate evaluation.
:::

### Change 2.3 — The reject option (p. 20), one sentence

**Location:** "…when the final score is below a threshold, the entry is marked Unclassified and sent to a reviewer."

::: revised
The archive applies this reject option: when the final score is below a threshold, or the text is too short to judge, the entry is marked Unclassified, the reason is shown, and the entry is sent to a reviewer.
:::

### Change 2.4 — New section after "Learning Rules from Verified Data" (p. 21): "Evaluating a Classifier Without Information Leakage"

**Answers:** items 1, 15 and 16.

::: revised
Evaluating a Classifier Without Information Leakage

An evaluation is valid only if the system being tested had no access to the answers of the test. Information leakage occurs when information about the test data enters the building of the model, for example, when features or rules are taken from the same records on which the model is later tested; it makes the measured accuracy higher than the accuracy on genuinely new data (Kaufman et al., 2012). The same holds for settings such as a weight or a threshold: if they are chosen by trying several values on the evaluation data, the best result is biased upward (Cawley & Talbot, 2010). Nested cross-validation avoids this by choosing the settings inside each training fold, using only the training records of that fold, and testing on the held-out record (Varma & Simon, 2006).

These concerns apply directly to rule-based systems built from a small collection. Rule terms suggested from verified entries, as in the association rule mining described above, are taken from the same entries on which the rules would be tested. The ManoboLit Archive therefore reports its accuracy in two ways: on the archive as built, and with every rule term that occurs only in the held-out entry removed before that entry is tested. Neither replaces a test on new texts labelled by an expert.

When the classes are unequal in size, accuracy alone can hide poor performance on the smaller classes. Precision, recall, and the F1-score computed for each class and averaged with equal weight (macro averaging) treat every genre alike, and a confusion matrix shows which genres are mistaken for which (Sokolova & Lapalme, 2009).
:::

### Change 2.5 — Statistical Word Alignment for Translation (pp. 21–22), replace the last sentence

**Location:** "A learned translation is used automatically only when its probability is high; lower-probability pairs are shown as suggestions for a reviewer."

**Answers:** item 5.

::: revised
Because the parallel corpus of the archive is small, a learned word pair is shown only as a suggestion: it is marked as learned, it is not counted as translated, and the word stays on the list of words that need a verified translation.
:::

### Change 2.6 — New section after "Finite-State Morphology and Lexical Validation" (p. 21): "Expanding a Lexicon Through Review"

**Answers:** items 7, 8, 9, 10 and 11.

::: revised
Expanding a Lexicon Through Review

Language documentation produces lasting records only when each item is transcribed, translated, and annotated by people who know the language (Himmelmann, 1998). A word found in a transcription is therefore not yet a lexicon entry: it may be a particle, a personal name, a loanword, or a spelling variant of a listed word, and its meaning must come from a speaker or a published source. For this reason, the ManoboLit Archive places unknown words in a review queue and adds them to the lexicon only after an administrator approves them with a meaning.

Spelling variation is common in Agusan Manobo, as the IP leaders noted during the evaluation, so the same word may appear in several written forms. The edit distance of Levenshtein (1966), the least number of single-letter insertions, deletions, and substitutions that turn one word into another, measures how close two spellings are. The archive uses it, together with known spelling alternations and affixes, to show possible duplicates to the reviewer, and it never merges two forms automatically.
:::

### Change 2.7 — Transcription Display of Recorded Performance (pp. 24–25), add a paragraph

**Answers:** items 12 and 13.

::: revised
Automatic speech recognition could turn a new recording into a draft transcription, but it requires a model trained for the language. The Massively Multilingual Speech project extended speech technology to more than a thousand languages (Pratap et al., 2024); its published language coverage lists Agusan Manobo for language identification only, with no speech-recognition model. New recordings in the ManoboLit Archive are therefore transcribed by a person while listening, and the system records how each transcription was produced.
:::

**Note:** the coverage of Agusan Manobo was checked on the MMS language-coverage page on December 4, 2026. Cite that page with its access date if your format requires it.

## Items to verify before submission

| Mark | Change | What is needed | Decision |
|---|---|---|---|
| Genre markers (Table A) | 2.1 | Table A completed from the source studies, and source and page entered for the 15 terms that match it (December 7, 2026). Still to do: the 184 genre terms of the four genres with no recorded source | Item 3, D4 |
| Folk-song subgenres | 2.1 | Stated from Maravilla (2024, p. 6); subgenres left to a later study | Q5 |
