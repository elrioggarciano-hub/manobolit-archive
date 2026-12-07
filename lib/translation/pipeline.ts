// Translation pipeline shared by the database engine (engine.ts) and the offline fallback (fallback.ts).
//
//   Input → preprocessing (tokenise once, normalise) → 1. verified phrase matching (longest first,
//   non-overlapping) → 2. word lookup (verified corpus / lexicon) → 3. morphology (affix stripping to
//   an SIL Webonary root) → 4. learned IBM Model 1 suggestion (NOT counted as translated) →
//   5. untranslated words listed for manual review → coverage and quality indicator.
//
// Each source word is counted exactly once: words inside a matched phrase are never looked up again,
// and translated output is never re-processed (the previous implementation replaced phrases inside the
// string and then looked the translated words up again, which could count a word twice).

import { normalizeToken, splitWithSeparators } from '../text/normalize'
import { MatchedPhrase, TranslationCoverage, TranslationQuality } from './types'
import { stripRiddleAnswer } from '../classification/textCleaning'

/**
 * Stored riddle translations append the editor's answer ("… Answer: Uling (Charcoal)"), which is not
 * part of the Manobo text. It is removed from both sides of a phrase pair before matching, so a riddle
 * is translated without giving its answer away, and the English side can still match typed input.
 */
export function cleanPhraseSide(text: string): string {
  return stripRiddleAnswer(text || '').replace(/\s+/g, ' ').trim()
}

export interface PipelinePhrase {
  source: string
  target: string
  ref?: string
  corpus: NonNullable<MatchedPhrase['sourceCorpus']>
}

export interface WordHit {
  target: string
  ref?: string
  corpus: NonNullable<MatchedPhrase['sourceCorpus']>
  /** LEXICON = the word itself is listed; MORPHOLOGY = found via affix stripping to a listed root */
  via: 'LEXICON' | 'MORPHOLOGY'
}

export interface PipelineSources {
  phrases: PipelinePhrase[]
  lookupWord: (normalized: string) => WordHit | null
  learned?: (normalized: string) => { target: string; probability: number } | null
}

export interface PipelineOutput {
  translatedText: string
  matchedPhrases: MatchedPhrase[]
  coverage: TranslationCoverage
}

const cap = (s: string) => (s ? s.charAt(0).toUpperCase() + s.slice(1) : s)
const startsUpper = (s: string) => /^\p{Lu}/u.test(s)

/** Presentation bands for the quality indicator. They describe dictionary coverage, NOT accuracy. */
export function qualityFromCoverage(coverage: number, exactPhrase: boolean, phraseOnly: boolean): TranslationQuality {
  if (exactPhrase) {
    return { level: 'VERIFIED_PHRASE', label: 'Verified phrase', note: 'The whole input matches a verified translation from the source studies.' }
  }
  const gloss = phraseOnly ? '' : ' Word-level glosses are not checked for grammar or meaning in context.'
  if (coverage >= 0.8) return { level: 'HIGH_COVERAGE', label: 'High coverage', note: `At least 80% of the words were found in verified sources.${gloss}` }
  if (coverage >= 0.5) return { level: 'PARTIAL', label: 'Partial', note: `50–79% of the words were found; the rest need manual review.${gloss}` }
  if (coverage > 0) return { level: 'LOW', label: 'Low', note: `Fewer than half of the words were found; treat the output as a rough gloss.${gloss}` }
  return { level: 'NONE', label: 'No match', note: 'None of the words are in the lexicon or the verified corpus.' }
}

export function runTranslationPipeline(text: string, sources: PipelineSources): PipelineOutput {
  const tokens = splitWithSeparators(text)
  const norms = tokens.map(normalizeToken)
  // positions (in `tokens`) of the word tokens, in order
  const wordPos: number[] = []
  norms.forEach((n, i) => { if (n) wordPos.push(i) })
  const words = wordPos.map(p => norms[p])
  const totalWords = words.length

  // ---- 1. Phrase matching on normalised word sequences (longest first, non-overlapping) ----
  const prepared = sources.phrases
    .map(p => ({ ...p, source: cleanPhraseSide(p.source), target: cleanPhraseSide(p.target) }))
    .map(p => ({ ...p, seq: splitWithSeparators(p.source).map(normalizeToken).filter(Boolean) }))
    .filter(p => p.seq.length > 0 && p.target.trim())
    .sort((a, b) => b.seq.length - a.seq.length)
  const byFirst = new Map<string, typeof prepared>()
  for (const p of prepared) {
    const list = byFirst.get(p.seq[0]) || []
    list.push(p)
    byFirst.set(p.seq[0], list)
  }

  const covered = new Array<boolean>(totalWords).fill(false)
  const spanStart = new Map<number, { end: number; phrase: (typeof prepared)[number] }>() // word index → span
  for (let i = 0; i < totalWords; i++) {
    if (covered[i]) continue
    for (const p of byFirst.get(words[i]) || []) {
      const L = p.seq.length
      if (i + L > totalWords) continue
      let ok = true
      for (let k = 0; k < L; k++) if (covered[i + k] || words[i + k] !== p.seq[k]) { ok = false; break }
      if (!ok) continue
      for (let k = 0; k < L; k++) covered[i + k] = true
      spanStart.set(i, { end: i + L - 1, phrase: p })
      break
    }
  }

  // ---- 2–5. Word level for uncovered words; rebuild the text once ----
  const matchedPhrases: MatchedPhrase[] = []
  let phraseWords = 0, lexiconWords = 0, morphologyWords = 0, learnedWords = 0
  const untranslated = new Map<string, { word: string; count: number }>()

  const out: string[] = []
  let w = 0 // current word index
  let skipUntilWord = -1 // inside a phrase span: drop tokens until this word index has passed
  for (let t = 0; t < tokens.length; t++) {
    const tok = tokens[t]
    if (!norms[t]) {
      // separator: dropped when it lies inside a phrase span
      if (w <= skipUntilWord) continue
      out.push(tok)
      continue
    }
    const idx = w++
    if (idx <= skipUntilWord) continue

    const span = spanStart.get(idx)
    if (span) {
      const L = span.end - idx + 1
      phraseWords += L
      skipUntilWord = span.end
      matchedPhrases.push({ original: span.phrase.source, translated: span.phrase.target, verseRef: span.phrase.ref, sourceCorpus: span.phrase.corpus, kind: 'PHRASE' })
      out.push(startsUpper(tok) ? cap(span.phrase.target) : span.phrase.target)
      continue
    }

    const norm = norms[t]
    const hit = sources.lookupWord(norm)
    if (hit) {
      if (hit.via === 'MORPHOLOGY') morphologyWords++
      else lexiconWords++
      matchedPhrases.push({ original: tok, translated: hit.target, verseRef: hit.ref, sourceCorpus: hit.corpus, kind: hit.via === 'MORPHOLOGY' ? 'MORPHOLOGY' : 'WORD' })
      out.push(startsUpper(tok) ? cap(hit.target) : hit.target)
      continue
    }

    const learned = sources.learned?.(norm)
    if (learned) {
      learnedWords++
      matchedPhrases.push({
        original: tok,
        translated: learned.target,
        verseRef: `Learned from verified archive texts (p = ${learned.probability.toFixed(2)})`,
        sourceCorpus: 'LEARNED_ALIGNMENT',
        probability: learned.probability,
        kind: 'LEARNED',
      })
      out.push(learned.target)
      // a learned suggestion is not a verified translation: the word stays on the review list
    }
    const u = untranslated.get(norm)
    if (u) u.count++
    else untranslated.set(norm, { word: tok, count: 1 })
    if (!learned) out.push(tok)
  }

  const translatedWords = phraseWords + lexiconWords + morphologyWords
  const untranslatedCount = totalWords - translatedWords
  const coverage = totalWords > 0 ? translatedWords / totalWords : 0
  const exactPhrase = spanStart.size === 1 && phraseWords === totalWords && totalWords > 0
  const phraseOnly = translatedWords > 0 && lexiconWords + morphologyWords === 0 && learnedWords === 0

  return {
    translatedText: out.join(''),
    matchedPhrases,
    coverage: {
      totalWords,
      translatedWords,
      phraseWords,
      lexiconWords,
      morphologyWords,
      learnedSuggestionWords: learnedWords,
      untranslatedWords: untranslatedCount,
      untranslatedList: Array.from(untranslated.entries()).map(([normalized, v]) => ({ normalized, word: v.word, count: v.count })),
      matchedPhraseCount: spanStart.size,
      coverage: Math.round(coverage * 1000) / 1000,
      exactPhraseMatch: exactPhrase,
      formula: 'Coverage = (words in matched phrases + words found in the lexicon + words found by affix stripping) ÷ total words. Learned suggestions are not counted. Each word is counted once.',
      quality: qualityFromCoverage(coverage, exactPhrase, phraseOnly),
    },
  }
}
