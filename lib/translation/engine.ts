import { prisma } from '@/lib/database/prisma'
import { TranslationLang, TranslationResult } from './types'
import { runTranslationPipeline } from './pipeline'
import { normalizeToken } from '../text/normalize'
import { translateText } from './fallback'
import { validateTextWithWebonary, lookupWebonaryTranslation } from './webonaryValidator'
import { getLexicon } from './lexiconStore'
import { getAlignmentModels } from './alignmentStore'
import { learnedTranslation } from './alignment'

export * from './types'
export { translateText } from './fallback'
export { validateTextWithWebonary, validateSingleWord, lookupWebonaryTranslation } from './webonaryValidator'

const LANG_FIELD: Record<TranslationLang, 'english' | 'manobo' | 'bisaya'> = {
  en: 'english',
  msm: 'manobo',
  ceb: 'bisaya',
}

function cleanText(text: string): string {
  return text.trim().replace(/\s+/g, ' ')
}

interface CachedParallelEntry {
  english: string
  manobo: string
  bisaya: string
  category: string
  sourceRef: string | null
}

let cachedCorpusEntries: CachedParallelEntry[] | null = null
let corpusCacheTimestamp = 0
const CORPUS_CACHE_TTL = 10 * 60 * 1000 // 10 minutes cache

export async function getDatabaseCorpusEntries(): Promise<CachedParallelEntry[]> {
  const now = Date.now()
  if (cachedCorpusEntries && now - corpusCacheTimestamp < CORPUS_CACHE_TTL) {
    return cachedCorpusEntries
  }
  try {
    const entries = await prisma.parallelTranslation.findMany({
      where: { isVerified: true },
      select: {
        english: true,
        manobo: true,
        bisaya: true,
        category: true,
        sourceRef: true,
      },
    })
    if (entries && entries.length > 0) {
      cachedCorpusEntries = entries
      corpusCacheTimestamp = now
      return entries
    }
  } catch (err) {
    console.warn('[TranslateEngine] Database fetch error, falling back to cached corpus if available:', err)
  }
  return cachedCorpusEntries || []
}

/**
 * Dynamic Server-Side Async Translation Engine
 * 1. Checks external Google Colab / Hugging Face Seq2Seq API if configured (COLAB_TRANSLATION_URL)
 * 2. Queries dynamic Supabase PostgreSQL ParallelTranslation table (Agusan Manobo Corpus + SIL Webonary)
 * 3. Falls back to the bundled lexicon when the database is unavailable
 * No general-purpose LLM (e.g. Gemini) translates: words come from the verified corpus, the lexicon
 * (SIL Webonary) and IBM Model 1 alignment learned from verified texts.
 */
export async function translateTextDynamic(
  text: string,
  sourceLang: TranslationLang = 'en',
  targetLang: TranslationLang = 'msm'
): Promise<TranslationResult> {
  const cleanedInput = cleanText(text)
  const lex = await getLexicon()
  const learnedModels = await getAlignmentModels()
  if (!cleanedInput) {
    return {
      translatedText: '',
      confidence: 1.0,
      sourceLang,
      targetLang,
      matchedPhrases: [],
      matchedWordsCount: 0,
      totalWordsCount: 0,
      corpusSource: 'ManoboLit Dynamic Translation Engine',
      engineType: 'DATABASE_DYNAMIC',
    }
  }

  // 1. Check external translation endpoint
  const colabUrl = process.env.COLAB_TRANSLATION_URL || process.env.HUGGINGFACE_TRANSLATION_URL
  if (colabUrl) {
    try {
      const controller = new AbortController()
      const timeoutId = setTimeout(() => controller.abort(), 3500)
      const res = await fetch(`${colabUrl.replace(/\/+$/, '')}/translate`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text: cleanedInput, sourceLang, targetLang }),
        signal: controller.signal,
      })
      clearTimeout(timeoutId)
      if (res.ok) {
        const data = await res.json()
        if (data.translatedText) {
          return {
            translatedText: data.translatedText,
            confidence: data.confidence ?? 0.94,
            sourceLang,
            targetLang,
            matchedPhrases: data.matchedPhrases ?? [],
            matchedWordsCount: data.matchedWordsCount ?? cleanedInput.split(/\s+/).length,
            totalWordsCount: cleanedInput.split(/\s+/).length,
            corpusSource: 'External Machine Translation Model (NLLB-200)',
            engineType: 'COLAB_NEURAL_NMT',
          }
        }
      }
    } catch {
      // Graceful fallback to dynamic database on Colab timeout or network error
    }
  }

  // 2. Query dynamic Supabase PostgreSQL ParallelTranslation records (for en, msm, ceb)
  try {
    const dbEntries = await getDatabaseCorpusEntries()

    if (dbEntries && dbEntries.length > 0) {
      const sourceField = LANG_FIELD[sourceLang]
      const targetField = LANG_FIELD[targetLang]

      // Verified multi-word phrases/sentences: the parallel corpus plus the lexicon's phrase rows
      const phrases = [
        ...dbEntries
          .filter(e => {
            const src = (e[sourceField] || '').trim()
            return src.length > 0 && (src.includes(' ') || e.category === 'PHRASE' || e.category === 'SENTENCE')
          })
          .map(e => ({
            source: e[sourceField],
            target: e[targetField],
            ref: e.sourceRef || 'Agusan Manobo Corpus (Supabase Database)',
            corpus: 'BIBLE_CORPUS' as const,
          })),
        ...lex.phrases.map(p => ({ source: p[sourceField], target: p[targetField], ref: p.verseRef, corpus: 'BIBLE_CORPUS' as const })),
      ]

      // Single-word map: verified parallel corpus first, then the archive word list
      const wordMap = new Map<string, { target: string; ref?: string }>()
      for (const e of dbEntries) {
        const src = (e[sourceField] || '').trim()
        const tgt = (e[targetField] || '').trim()
        if (!src || !tgt || src.includes(' ')) continue
        const key = normalizeToken(src)
        if (key && !wordMap.has(key)) wordMap.set(key, { target: tgt, ref: e.sourceRef || undefined })
      }
      for (const w of lex.words) {
        const key = normalizeToken(w[sourceField] || '')
        const tgt = w[targetField]
        if (key && tgt && !wordMap.has(key)) wordMap.set(key, { target: tgt, ref: 'ManoboLit Archive Lexicon' })
      }

      const out = runTranslationPipeline(cleanedInput, {
        phrases,
        lookupWord: norm => {
          const hit = wordMap.get(norm)
          if (hit) return { target: hit.target, ref: hit.ref || 'Agusan Manobo Corpus (Database)', corpus: 'BIBLE_CORPUS', via: 'LEXICON' }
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

      const manoboTextToValidate = sourceLang === 'msm' ? cleanedInput : (targetLang === 'msm' ? out.translatedText : '')
      const webonaryValidation = manoboTextToValidate ? validateTextWithWebonary(manoboTextToValidate, lex, 'msm') : undefined

      return {
        translatedText: out.translatedText,
        // Coverage of verified sources (each word counted once); not a measure of translation accuracy
        confidence: c.coverage,
        sourceLang,
        targetLang,
        matchedPhrases: out.matchedPhrases,
        matchedWordsCount: c.translatedWords,
        totalWordsCount: c.totalWords,
        corpusSource: 'Supabase PostgreSQL Parallel Corpus (Agusan Manobo)',
        engineType: 'DATABASE_DYNAMIC',
        webonaryValidation,
        // same definitions as the fallback path (fallback.ts)
        bibleWordsCount: out.matchedPhrases.filter(m => m.sourceCorpus === 'BIBLE_CORPUS' && m.kind !== 'PHRASE').length + c.phraseWords,
        webonaryWordsCount: out.matchedPhrases.filter(m => m.sourceCorpus === 'SIL_WEBONARY').length,
        learnedWordsCount: c.learnedSuggestionWords,
        coverage: c,
      }
    }
  } catch (dbErr) {
    console.warn('Dynamic database translation failed, falling back to the bundled lexicon:', dbErr)
  }

  // 3. Offline fallback (bundled lexicon) when the database is unavailable
  const fallbackResult = translateText(cleanedInput, sourceLang, targetLang, lex, learnedModels)
  const manoboFallback = sourceLang === 'msm' ? cleanedInput : (targetLang === 'msm' ? fallbackResult.translatedText : '')
  return {
    ...fallbackResult,
    corpusSource: 'ManoboLit Dynamic Translation Engine',
    webonaryValidation: manoboFallback ? validateTextWithWebonary(manoboFallback, lex, 'msm') : undefined,
  }
}
