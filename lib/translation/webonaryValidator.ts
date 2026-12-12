import { WebonaryValidationReport, WordValidation } from './types'
import { Lexicon, LexiconWord, WebonaryEntry } from './lexicon'
import { normalizeToken } from '../text/normalize'

// SIL Webonary validation and finite-state affix decomposition.
// No dictionary data lives here: entries, dialect variants and affixes come from the
// Lexicon (LexiconEntry table, see lexiconStore.ts), passed in by the caller.

export type { WebonaryEntry } from './lexicon'

interface EnglishLookupBucket {
  msm: WebonaryEntry
  ceb?: WebonaryEntry
}

interface WebonaryIndex {
  byForm: Map<string, WebonaryEntry>
  byEnglish: Map<string, EnglishLookupBucket>
  byBisaya: Map<string, WebonaryEntry>
}

const EN_STOPWORDS = new Set([
  'a', 'an', 'the', 'of', 'in', 'on', 'at', 'to', 'for', 'by', 'with', 'from',
  'is', 'are', 'was', 'were', 'be', 'been', 'or', 'and', 'as', 'it', 'its',
  'this', 'that', 'one', 'someone', 'something', 'so', 'st',
])

const webonaryIndexCache = new WeakMap<WebonaryEntry[], WebonaryIndex>()
const corpusIndexCache = new WeakMap<LexiconWord[], Map<string, LexiconWord>>()

function cleanGlossClauses(raw: string): string[] {
  return raw
    .toLowerCase()
    .split(/\s*[\/,;]\s*/)
    .map((c) => c.replace(/\([^)]*\)/g, '').replace(/\.+$/, '').replace(/\s+/g, ' ').trim())
    .filter(Boolean)
}

function getWebonaryIndex(entries: WebonaryEntry[]): WebonaryIndex {
  const cached = webonaryIndexCache.get(entries)
  if (cached) return cached

  const byForm = new Map<string, WebonaryEntry>()
  const byEnglish = new Map<string, EnglishLookupBucket>()
  const byBisaya = new Map<string, WebonaryEntry>()

  const setEnglish = (key: string, entry: WebonaryEntry) => {
    if (!key) return
    const existing = byEnglish.get(key)
    const hasCeb = Boolean(entry.bisaya && entry.bisaya.trim())
    if (!existing) {
      byEnglish.set(key, { msm: entry, ceb: hasCeb ? entry : undefined })
    } else if (!existing.ceb && hasCeb) {
      existing.ceb = entry
    }
  }

  for (const entry of entries) {
    const m = normalizeToken(entry.manobo)
    if (m && !byForm.has(m)) byForm.set(m, entry)
    const r = normalizeToken(entry.root)
    if (r && !byForm.has(r)) byForm.set(r, entry)

    for (const clause of cleanGlossClauses(entry.english || '')) {
      setEnglish(clause, entry)
    }

    if (entry.bisaya && entry.bisaya.trim()) {
      for (const clause of cleanGlossClauses(entry.bisaya)) {
        if (!byBisaya.has(clause)) byBisaya.set(clause, entry)
      }
    }
  }

  // Second pass: index individual non-stopword tokens only for concise (<= 2 word) clauses
  // so exact clause matches always take priority and long definitions never pollute common words.
  for (const entry of entries) {
    for (const clause of cleanGlossClauses(entry.english || '')) {
      const words = clause.split(/\s+/).filter(Boolean)
      if (words.length === 2) {
        for (const w of words) {
          if (w.length >= 2 && !EN_STOPWORDS.has(w)) setEnglish(w, entry)
        }
      }
    }
    if (entry.bisaya && entry.bisaya.trim()) {
      for (const clause of cleanGlossClauses(entry.bisaya)) {
        const words = clause.split(/\s+/).filter(Boolean)
        if (words.length === 2) {
          for (const w of words) {
            if (w.length >= 2 && !byBisaya.has(w)) byBisaya.set(w, entry)
          }
        }
      }
    }
  }

  const index: WebonaryIndex = { byForm, byEnglish, byBisaya }
  webonaryIndexCache.set(entries, index)
  return index
}

function getCorpusIndex(words: LexiconWord[]): Map<string, LexiconWord> {
  const cached = corpusIndexCache.get(words)
  if (cached) return cached
  const map = new Map<string, LexiconWord>()
  for (const entry of words) {
    const key = normalizeToken(entry.manobo)
    if (key && !map.has(key)) map.set(key, entry)
  }
  corpusIndexCache.set(words, map)
  return map
}

/**
 * Validates a single word against the SIL Webonary dictionary standard
 */
export function validateSingleWord(rawWord: string, lex: Lexicon): WordValidation {
  const clean = normalizeToken(rawWord)
  if (!clean) {
    return {
      word: rawWord,
      normalizedWord: clean,
      status: 'UNREGISTERED',
      source: 'Punctuation / Symbol',
    }
  }

  const idx = getWebonaryIndex(lex.webonary)

  // 1. Direct match in SIL Webonary dictionary
  const directMatch = idx.byForm.get(clean)
  if (directMatch) {
    return {
      word: rawWord,
      normalizedWord: clean,
      status: 'VERIFIED_SIL',
      partOfSpeech: directMatch.partOfSpeech,
      rootWord: directMatch.root,
      definition: directMatch.definition || `${directMatch.english}${directMatch.bisaya ? ` (${directMatch.bisaya})` : ''}`,
      source: 'SIL Webonary (Agusan Manobo Dictionary)',
    }
  }

  // 2. Check dialect variant
  if (lex.dialectVariants[clean]) {
    const variant = lex.dialectVariants[clean]
    const standardMatch = idx.byForm.get(normalizeToken(variant.standard))
    return {
      word: rawWord,
      normalizedWord: clean,
      status: 'DIALECT_VARIANT',
      partOfSpeech: standardMatch?.partOfSpeech || 'VARIANT',
      rootWord: variant.standard,
      definition: standardMatch?.definition || `Dialect form of ${variant.standard}`,
      notes: variant.notes,
      source: 'SIL Webonary (Dialect Variant Standard)',
    }
  }

  // 3. Morphological Affix Decomposition (stripping Agusan Manobo affixes)
  for (const prefix of lex.prefixes) {
    if (clean.startsWith(prefix) && clean.length > prefix.length + 2) {
      const strippedRoot = clean.slice(prefix.length)
      const rootMatch = idx.byForm.get(strippedRoot)
      if (rootMatch) {
        return {
          word: rawWord,
          normalizedWord: clean,
          status: 'AFFIXED_SIL_ROOT',
          partOfSpeech: rootMatch.partOfSpeech === 'VERB' ? 'VERB (Affixed)' : `${rootMatch.partOfSpeech} (Affixed)`,
          rootWord: rootMatch.root,
          definition: `Affixed form of root '${rootMatch.root}' (${rootMatch.english})`,
          notes: `Prefix [${prefix}-] attached to verified SIL root`,
          source: 'SIL Webonary Morphological Decomposition',
        }
      }
    }
  }

  // Also check suffix
  for (const suffix of lex.suffixes) {
    if (clean.endsWith(suffix) && clean.length > suffix.length + 2) {
      const strippedRoot = clean.slice(0, -suffix.length)
      const rootMatch = idx.byForm.get(strippedRoot)
      if (rootMatch) {
        return {
          word: rawWord,
          normalizedWord: clean,
          status: 'AFFIXED_SIL_ROOT',
          partOfSpeech: rootMatch.partOfSpeech,
          rootWord: rootMatch.root,
          definition: `Affixed form of root '${rootMatch.root}' (${rootMatch.english})`,
          notes: `Suffix [-${suffix}] attached to verified SIL root`,
          source: 'SIL Webonary Morphological Decomposition',
        }
      }
    }
  }

  // 4. Secondary fallback: check thesis literature corpus
  const corpusMatch = getCorpusIndex(lex.words).get(clean)
  if (corpusMatch) {
    return {
      word: rawWord,
      normalizedWord: clean,
      status: 'VERIFIED_SIL',
      partOfSpeech: corpusMatch.category,
      rootWord: clean,
      definition: `${corpusMatch.english} (${corpusMatch.bisaya})`,
      notes: corpusMatch.notes || 'Documented in Agusan Manobo thesis corpus',
      source: 'Agusan Manobo Thesis Corpus (Maravilla / Catipay)',
    }
  }

  // 5. Attested in the Agusan Manobo Bible (Kasuyatan to Diyus), directly or as an affixed form of an attested root
  if (lex.attested && lex.attested.size > 0) {
    const att = lex.attested.get(clean)
    if (att) {
      return {
        word: rawWord,
        normalizedWord: clean,
        status: 'ATTESTED_BIBLE',
        rootWord: clean,
        definition: `Attested ${att.count}× in the Agusan Manobo Bible`,
        notes: `e.g. ${att.ref}`,
        source: 'Agusan Manobo Bible (Kasuyatan to Diyus, © 1999 Wycliffe Bible Translators)',
      }
    }
    const roots: [string, string][] = [
      ...lex.prefixes.filter(p => clean.startsWith(p) && clean.length > p.length + 2).map(p => [clean.slice(p.length), `prefix [${p}-]`] as [string, string]),
      ...lex.suffixes.filter(s => clean.endsWith(s) && clean.length > s.length + 2).map(s => [clean.slice(0, -s.length), `suffix [-${s}]`] as [string, string]),
    ]
    for (const [root, affix] of roots) {
      const r = lex.attested.get(root)
      if (r) {
        return {
          word: rawWord,
          normalizedWord: clean,
          status: 'ATTESTED_BIBLE',
          rootWord: root,
          definition: `Affixed form of '${root}', attested ${r.count}× in the Agusan Manobo Bible`,
          notes: `${affix} + root '${root}' (e.g. ${r.ref})`,
          source: 'Agusan Manobo Bible (Kasuyatan to Diyus, © 1999 Wycliffe Bible Translators)',
        }
      }
    }
  }

  // 6. Unregistered oral word
  return {
    word: rawWord,
    normalizedWord: clean,
    status: 'UNREGISTERED',
    source: 'Oral Tradition / Uncatalogued Lexeme',
    notes: 'Candidate lexeme for field verification and dictionary expansion',
  }
}

/**
 * Validates an entire sentence or phrase against the SIL Webonary dictionary
 */
export function validateTextWithWebonary(
  text: string,
  lex: Lexicon,
  sourceLang: string = 'msm'
): WebonaryValidationReport {
  if (sourceLang !== 'msm') {
    return {
      totalTokens: 0,
      verifiedTokens: 0,
      verificationRate: 1.0,
      validatedWords: [],
      lexicalAuthority: 'SIL International Webonary (Agusan Manobo, ISO 639-3)',
      summaryNote: 'Validation is optimized for Agusan Manobo input text.',
    }
  }

  const tokens = text.trim().split(/\s+/).filter((t) => t.length > 0)
  if (tokens.length === 0) {
    return {
      totalTokens: 0,
      verifiedTokens: 0,
      verificationRate: 0,
      validatedWords: [],
      lexicalAuthority: 'SIL International Webonary (Agusan Manobo, ISO 639-3)',
      summaryNote: 'No text provided for lexical validation.',
    }
  }

  const validations: WordValidation[] = tokens.map((token) => validateSingleWord(token, lex))
  const verifiedCount = validations.filter(
    (v) => v.status === 'VERIFIED_SIL' || v.status === 'AFFIXED_SIL_ROOT' || v.status === 'DIALECT_VARIANT' || v.status === 'ATTESTED_BIBLE'
  ).length

  const rate = tokens.length > 0 ? Math.round((verifiedCount / tokens.length) * 100) / 100 : 0

  return {
    totalTokens: tokens.length,
    verifiedTokens: verifiedCount,
    verificationRate: rate,
    validatedWords: validations,
    lexicalAuthority: lex.attested && lex.attested.size > 0
      ? 'SIL International Webonary (Agusan Manobo, ISO 639-3: msm) + Agusan Manobo Bible (Kasuyatan to Diyus)'
      : 'SIL International Webonary (Agusan Manobo, ISO 639-3: msm)',
    summaryNote: `${verifiedCount} of ${tokens.length} words (${Math.round(rate * 100)}%) validated against the SIL Webonary${lex.attested && lex.attested.size > 0 ? ' and the Agusan Manobo Bible' : ''}.`,
  }
}

/**
 * Searches the SIL Webonary Dictionary to supplement translations when missing from the archive lexicon.
 */
export function lookupWebonaryTranslation(
  rawWord: string,
  sourceLang: 'en' | 'msm' | 'ceb',
  targetLang: 'en' | 'msm' | 'ceb',
  lex: Lexicon
): { translation: string; source: string; notes?: string; rootWord?: string } | null {
  const clean = normalizeToken(rawWord)
  if (!clean) return null

  const idx = getWebonaryIndex(lex.webonary)

  // 1. Manobo -> English or Bisaya
  if (sourceLang === 'msm') {
    const val = validateSingleWord(clean, lex)
    if (val.status !== 'UNREGISTERED') {
      const match =
        idx.byForm.get(val.normalizedWord) ??
        (val.rootWord ? idx.byForm.get(normalizeToken(val.rootWord)) : undefined)
      if (match) {
        const trans =
          targetLang === 'ceb'
            ? match.bisaya?.trim()
            : match.english.split(' / ')[0].split(' (')[0].trim()
        if (!trans) return null
        return {
          translation: trans,
          source: 'SIL Webonary Dictionary (ISO 639-3: msm)',
          notes: val.notes || match.definition,
          rootWord: match.root,
        }
      }
    }
    return null
  }

  // 2. English -> Manobo or Bisaya
  if (sourceLang === 'en') {
    const bucket = idx.byEnglish.get(clean)
    if (!bucket) return null
    const entry = targetLang === 'ceb' ? bucket.ceb : bucket.msm
    if (!entry) return null
    const trans = targetLang === 'msm' ? entry.manobo : entry.bisaya?.trim()
    if (!trans) return null
    return {
      translation: trans,
      source: 'SIL Webonary Dictionary (ISO 639-3: msm)',
      notes: entry.definition || entry.english,
      rootWord: entry.root,
    }
  }

  // 3. Bisaya -> Manobo or English
  if (sourceLang === 'ceb') {
    const entry = idx.byBisaya.get(clean)
    if (!entry) return null
    const trans = targetLang === 'msm' ? entry.manobo : entry.english.split(' / ')[0].trim()
    if (!trans) return null
    return {
      translation: trans,
      source: 'SIL Webonary Dictionary (ISO 639-3: msm)',
      notes: entry.definition || entry.bisaya,
      rootWord: entry.root,
    }
  }

  return null
}
