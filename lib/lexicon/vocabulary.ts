// Automatic vocabulary extraction (pure functions, no database access).
//
// For a Manobo text: tokenise → normalise → check each word against the lexicon (dictionary entry,
// archive word, dialect variant, or affix + listed root) → words not in the lexicon become CANDIDATES
// for the pending-vocabulary queue. A candidate is never added to the lexicon automatically; an
// administrator reviews it. Possible duplicates and spelling variants are only FLAGGED, never merged.

import { normalizeToken, splitWithSeparators, variantSkeleton } from '../text/normalize'
import { stripRiddleAnswer } from '../classification/textCleaning'
import { validateSingleWord } from '../translation/webonaryValidator'
import { levenshteinSimilarity } from '../classification/fuzzy'
import type { Lexicon } from '../translation/lexicon'

export interface Candidate {
  normalized: string
  word: string // first surface form seen
  count: number
  line: string // example context
}

export interface ExtractionResult {
  totalWords: number
  knownWords: number
  candidates: Candidate[]
}

/** Validator statuses meaning "this word (or its root) is already a lexicon entry with a translation". */
const KNOWN = new Set(['VERIFIED_SIL', 'AFFIXED_SIL_ROOT', 'DIALECT_VARIANT'])

export function isValidCandidate(norm: string): boolean {
  return norm.length >= 2 && !/\d/.test(norm)
}

export function extractCandidates(text: string, lex: Lexicon): ExtractionResult {
  const cleaned = stripRiddleAnswer(text || '')
  const lines = cleaned.split(/\r?\n|(?<=[.!?])\s+/).map(l => l.trim()).filter(Boolean)
  const found = new Map<string, Candidate>()
  let totalWords = 0
  let knownWords = 0
  const knownCache = new Map<string, boolean>()
  // Single-word archive/approved WORD entries (kind WORD) are lexicon entries too
  const wordForms = new Set(lex.words.map(w => normalizeToken(w.manobo)).filter(f => f && !f.includes(' ')))

  for (const line of lines) {
    for (const tok of splitWithSeparators(line)) {
      const norm = normalizeToken(tok)
      if (!norm) continue
      totalWords++
      let known = knownCache.get(norm)
      if (known === undefined) {
        known = wordForms.has(norm) || KNOWN.has(validateSingleWord(norm, lex).status)
        knownCache.set(norm, known)
      }
      if (known) { knownWords++; continue }
      if (!isValidCandidate(norm)) continue
      const c = found.get(norm)
      if (c) c.count++
      else found.set(norm, { normalized: norm, word: tok.replace(/^[^\p{L}]+|[^\p{L}]+$/gu, ''), count: 1, line: line.slice(0, 240) })
    }
  }
  return { totalWords, knownWords, candidates: Array.from(found.values()) }
}

export interface KnownForm {
  form: string // normalised
  lexiconId?: string
  pendingId?: string
  gloss?: string
}

export interface DuplicateHint {
  form: string
  lexiconId?: string
  pendingId?: string
  gloss?: string
  similarity: number
  reason: 'SPELLING_VARIANT' | 'AFFIXED_FORM' | 'SIMILAR_SPELLING'
}

/**
 * Possible duplicates of a candidate among lexicon forms and other pending words. Reasons:
 *  - SPELLING_VARIANT: same orthographic skeleton (o/u alternation, doubled letters, hyphen)
 *  - AFFIXED_FORM: candidate = known prefix + form, or form + known suffix
 *  - SIMILAR_SPELLING: Levenshtein similarity ≥ 0.8 (both forms ≥ 4 letters)
 * These are hints for the reviewer: similar-looking words can have different meanings.
 */
export function findPossibleDuplicates(
  norm: string,
  forms: KnownForm[],
  prefixes: string[],
  suffixes: string[],
  limit = 5
): DuplicateHint[] {
  const skel = variantSkeleton(norm)
  const hints = new Map<string, DuplicateHint>()
  const add = (f: KnownForm, similarity: number, reason: DuplicateHint['reason']) => {
    const key = `${f.lexiconId || f.pendingId || ''}:${f.form}`
    const prev = hints.get(key)
    if (!prev || similarity > prev.similarity) hints.set(key, { form: f.form, lexiconId: f.lexiconId, pendingId: f.pendingId, gloss: f.gloss, similarity: Math.round(similarity * 100) / 100, reason })
  }
  for (const f of forms) {
    if (!f.form || f.form === norm) continue
    if (variantSkeleton(f.form) === skel) { add(f, levenshteinSimilarity(norm, f.form), 'SPELLING_VARIANT'); continue }
    const affixed =
      prefixes.some(p => norm === p + f.form || norm === p + '-' + f.form) ||
      suffixes.some(s => norm === f.form + s || norm === f.form + '-' + s)
    if (affixed && f.form.length >= 3) { add(f, levenshteinSimilarity(norm, f.form), 'AFFIXED_FORM'); continue }
    if (norm.length >= 4 && f.form.length >= 4) {
      const sim = levenshteinSimilarity(norm, f.form)
      if (sim >= 0.8) add(f, sim, 'SIMILAR_SPELLING')
    }
  }
  return Array.from(hints.values()).sort((a, b) => b.similarity - a.similarity).slice(0, limit)
}

export interface VocabContext {
  sourceType: string
  sourceId: string
  sourceTitle: string
  line: string
  count: number
}

/**
 * Merge rule for re-scans: contexts from the re-scanned sources REPLACE that source's earlier
 * contexts (so re-scanning the same text never double counts); other sources' contexts are kept.
 * occurrences = sum of the merged context counts.
 */
export function mergeContexts(
  previous: VocabContext[],
  rescannedSourceKeys: Set<string>,
  fresh: VocabContext[]
): { contexts: VocabContext[]; occurrences: number } {
  const kept = previous.filter(c => !rescannedSourceKeys.has(`${c.sourceType}:${c.sourceId}`))
  const contexts = [...kept, ...fresh]
  return { contexts, occurrences: contexts.reduce((s, c) => s + c.count, 0) }
}
