// Shared token normalisation for Agusan Manobo text (translation lookup, vocabulary extraction,
// duplicate detection). Client-safe: no database imports.
//
// Rules (documented in the manuscript, Chapter 3 "Data Preprocessing"):
//   1. Unicode NFD, then remove combining marks — stress/accent marks are folded (kapoít → kapoit).
//   2. Lower-case.
//   3. Keep only a–z, 0–9 and the hyphen; apostrophes and punctuation are removed (the lexicon
//      stores forms without apostrophes).
//   4. Trim leading/trailing hyphens.

export function normalizeToken(raw: string): string {
  return raw
    .normalize('NFD')
    .replace(/\p{M}+/gu, '')
    .toLowerCase()
    .replace(/[^a-z0-9-]/g, '')
    .replace(/^-+|-+$/g, '')
}

/** Splits text into tokens, keeping whitespace/punctuation separators so the text can be rebuilt. */
export function splitWithSeparators(text: string): string[] {
  return text.split(/(\s+|[.,!?;:"“”‘’()[\]{}…]+)/).filter(t => t !== '')
}

/** Normalised word tokens of a text (separators and empty tokens removed). */
export function wordTokens(text: string): string[] {
  return splitWithSeparators(text)
    .map(normalizeToken)
    .filter(Boolean)
}

/**
 * Orthographic skeleton used only to FLAG possible spelling variants for a reviewer (never to merge):
 * folds the o/u alternation reported for Agusan Manobo spelling (e.g. Bunawan "u" vs Trento "o"),
 * removes hyphens and collapses doubled letters.
 */
export function variantSkeleton(norm: string): string {
  return norm.replace(/-/g, '').replace(/u/g, 'o').replace(/(.)\1+/g, '$1')
}
