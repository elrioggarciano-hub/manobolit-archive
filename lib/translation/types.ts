export type TranslationLang = 'en' | 'msm' | 'ceb'

export interface WordValidation {
  word: string
  normalizedWord: string
  status: 'VERIFIED_SIL' | 'AFFIXED_SIL_ROOT' | 'DIALECT_VARIANT' | 'ATTESTED_BIBLE' | 'UNREGISTERED'
  partOfSpeech?: string
  rootWord?: string
  definition?: string
  notes?: string
  source: string
}

export interface WebonaryValidationReport {
  totalTokens: number
  verifiedTokens: number
  verificationRate: number
  validatedWords: WordValidation[]
  lexicalAuthority: string
  summaryNote: string
  aiAssisted?: boolean
}

export interface MatchedPhrase {
  original: string
  translated: string
  verseRef?: string
  sourceCorpus?: 'BIBLE_CORPUS' | 'SIL_WEBONARY' | 'LEARNED_ALIGNMENT'
  /** For learned translations: IBM Model 1 probability t(target | source) */
  probability?: number
  /** How the item was matched: whole phrase, listed word, affix stripping, or learned suggestion */
  kind?: 'PHRASE' | 'WORD' | 'MORPHOLOGY' | 'LEARNED'
}

export interface TranslationQuality {
  level: 'VERIFIED_PHRASE' | 'HIGH_COVERAGE' | 'PARTIAL' | 'LOW' | 'NONE'
  label: string
  /** Plain-language caveat. Coverage describes dictionary coverage, not translation accuracy. */
  note: string
}

export interface TranslationCoverage {
  totalWords: number
  /** phraseWords + lexiconWords + morphologyWords (each source word counted once) */
  translatedWords: number
  phraseWords: number
  lexiconWords: number
  morphologyWords: number
  /** IBM Model 1 suggestions shown in the output but NOT counted as translated */
  learnedSuggestionWords: number
  untranslatedWords: number
  untranslatedList: { normalized: string; word: string; count: number }[]
  matchedPhraseCount: number
  /** translatedWords ÷ totalWords, 0–1 */
  coverage: number
  exactPhraseMatch: boolean
  formula: string
  quality: TranslationQuality
}

export interface TranslationResult {
  translatedText: string
  confidence: number
  sourceLang: TranslationLang
  targetLang: TranslationLang
  matchedPhrases: MatchedPhrase[]
  matchedWordsCount: number
  totalWordsCount: number
  corpusSource: string
  /** COLAB_NEURAL_NMT = the fine-tuned NLLB-200 served from Colab (only when COLAB_TRANSLATION_URL is set) */
  engineType: 'DATABASE_DYNAMIC' | 'COLAB_NEURAL_NMT' | 'CORPUS_FALLBACK'
  webonaryValidation?: WebonaryValidationReport
  bibleWordsCount?: number
  webonaryWordsCount?: number
  /** Words filled by the learned alignment model (not counted as verified coverage) */
  learnedWordsCount?: number
  /** Word-level accounting of the pipeline (phrase / lexicon / morphology / untranslated) */
  coverage?: TranslationCoverage
}
