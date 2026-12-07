// Offline corpus translator. Word and phrase data come from the Lexicon (database), never from code.
import { Lexicon } from './lexicon'
import { AlignmentModels, learnedTranslation } from './alignment'
import { TranslationLang, TranslationResult } from './types'
import { runTranslationPipeline } from './pipeline'
import { normalizeToken } from '../text/normalize'
import { lookupWebonaryTranslation } from './webonaryValidator'

const LANG_FIELD: Record<TranslationLang, 'english' | 'manobo' | 'bisaya'> = {
  en: 'english',
  msm: 'manobo',
  ceb: 'bisaya',
}

function cleanText(text: string): string {
  return text.trim().replace(/\s+/g, ' ')
}

export function translateText(
  text: string,
  sourceLang: TranslationLang,
  targetLang: TranslationLang,
  lex: Lexicon,
  learnedModels?: AlignmentModels | null
): TranslationResult {
  const cleanedInput = cleanText(text)
  const corpusSource = 'ManoboLit Archive Lexicon (Primary) + SIL Webonary Dictionary (Supplementary) + Learned Alignment'

  if (!cleanedInput) {
    return {
      translatedText: '',
      confidence: 1.0,
      sourceLang,
      targetLang,
      matchedPhrases: [],
      matchedWordsCount: 0,
      totalWordsCount: 0,
      corpusSource,
      engineType: 'CORPUS_FALLBACK',
      bibleWordsCount: 0,
      webonaryWordsCount: 0,
    }
  }

  const sourceField = LANG_FIELD[sourceLang]
  const targetField = LANG_FIELD[targetLang]

  // Archive word list (verified source-study vocabulary), keyed by normalised form
  const wordMap = new Map<string, string>()
  for (const entry of lex.words) {
    const src = normalizeToken(entry[sourceField] || '')
    const tgt = entry[targetField]
    if (src && tgt && !wordMap.has(src)) wordMap.set(src, tgt)
  }

  const out = runTranslationPipeline(cleanedInput, {
    phrases: lex.phrases.map(p => ({ source: p[sourceField], target: p[targetField], ref: p.verseRef, corpus: 'BIBLE_CORPUS' as const })),
    lookupWord: norm => {
      const archive = wordMap.get(norm)
      if (archive) return { target: archive, ref: 'ManoboLit Archive Lexicon', corpus: 'BIBLE_CORPUS', via: 'LEXICON' }
      const web = lookupWebonaryTranslation(norm, sourceLang, targetLang, lex)
      if (web) {
        return {
          target: web.translation,
          ref: 'SIL International Webonary (ISO 639-3: msm)',
          corpus: 'SIL_WEBONARY',
          via: web.rootWord && web.rootWord.toLowerCase() !== norm ? 'MORPHOLOGY' : 'LEXICON',
        }
      }
      return null
    },
    learned: norm => learnedTranslation(learnedModels, sourceLang, targetLang, norm),
  })
  const c = out.coverage

  return {
    translatedText: out.translatedText,
    confidence: c.coverage,
    sourceLang,
    targetLang,
    matchedPhrases: out.matchedPhrases,
    matchedWordsCount: c.translatedWords,
    totalWordsCount: c.totalWords,
    corpusSource,
    engineType: 'CORPUS_FALLBACK',
    bibleWordsCount: out.matchedPhrases.filter(m => m.sourceCorpus === 'BIBLE_CORPUS' && m.kind !== 'PHRASE').length + c.phraseWords,
    webonaryWordsCount: out.matchedPhrases.filter(m => m.sourceCorpus === 'SIL_WEBONARY').length,
    learnedWordsCount: c.learnedSuggestionWords,
    coverage: c,
  }
}
