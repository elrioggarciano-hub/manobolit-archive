// Form features: properties of how a piece is shaped, not which words it uses (client-safe, no database).
//
// The character n-grams of the genre model only recognise spellings seen in the verified entries, so a new
// text in another spelling or variety gets almost no signal (hold-out test of 2026-12-07: 1 of 5 correct).
// The shape of a piece carries over to new texts: proverbs and riddles are short, songs and folktales are
// long; a riddle is recorded with its answer; a question is asked in the text. The model learns how much
// each property counts from the verified entries; no genre is assigned here.
//
// Fixed list, in this order. The values are stored in the model artifact as a vectorizer with analyzer
// 'form'; inference recomputes them from the raw input with this same function.

export const FORM_FEATURE_NAMES = ['form:length', 'form:answer', 'form:question'] as const

/** Words in the longest text that the length feature is scaled to (longer texts count as 1). */
const LENGTH_SCALE_WORDS = 500

const countWords = (s: string) => (s.match(/[\p{L}\p{N}][\p{L}\p{N}'’-]*/gu) || []).length

/**
 * @param input  the same record the model reads (transcription and translation)
 * @param answerRegex  the artifact's answer-marker pattern ("Answer: …"), built by buildPreprocessRegexes
 */
export function computeFormFeatures(input: Record<string, string | null | undefined>, answerRegex: RegExp | null): number[] {
  const transcription = (input.transcription || '').toString()
  const translation = (input.translation || '').toString()
  // The oral text; free text typed without a transcription arrives in the translation field
  const oral = transcription.trim() ? transcription : translation
  const words = countWords(oral)
  const length = Math.min(1, Math.log1p(words) / Math.log1p(LENGTH_SCALE_WORDS))
  // A fresh, non-global copy: RegExp.test on a /g pattern keeps state between calls
  const answer = answerRegex ? new RegExp(answerRegex.source, answerRegex.flags.replace('g', '')).test(`${transcription}\n${translation}`) : false
  const question = /[?¿]/.test(oral)
  return [length, answer ? 1 : 0, question ? 1 : 0]
}
