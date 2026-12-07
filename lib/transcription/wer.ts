// Word and character error rates for evaluating a speech recogniser against a human transcription.
// Both texts are normalised the same way as the rest of the system (lib/text/normalize: stress marks
// folded, lower case, punctuation removed) and editorial riddle answers ("Answer: …") are removed from
// the reference, since they are not spoken Manobo text.

import { wordTokens } from '../text/normalize'
import { stripRiddleAnswer } from '../classification/textCleaning'

export interface ErrorCounts {
  substitutions: number
  deletions: number
  insertions: number
  /** length of the reference (words or characters) */
  reference: number
  /** (S + D + I) / reference; null for an empty reference */
  rate: number | null
}

/** Levenshtein alignment between two sequences, with the S/D/I breakdown. */
export function alignErrors<T>(ref: T[], hyp: T[]): ErrorCounts {
  const n = ref.length, m = hyp.length
  // d[i][j] = [cost, S, D, I]
  let prev: [number, number, number, number][] = Array.from({ length: m + 1 }, (_, j) => [j, 0, 0, j])
  for (let i = 1; i <= n; i++) {
    const cur: [number, number, number, number][] = [[i, 0, i, 0]]
    for (let j = 1; j <= m; j++) {
      const same = ref[i - 1] === hyp[j - 1]
      const sub = prev[j - 1], del = prev[j], ins = cur[j - 1]
      const options: [number, number, number, number][] = [
        [sub[0] + (same ? 0 : 1), sub[1] + (same ? 0 : 1), sub[2], sub[3]],
        [del[0] + 1, del[1], del[2] + 1, del[3]],
        [ins[0] + 1, ins[1], ins[2], ins[3] + 1],
      ]
      options.sort((a, b) => a[0] - b[0])
      cur.push(options[0])
    }
    prev = cur
  }
  const [cost, s, d, ins] = prev[m]
  return { substitutions: s, deletions: d, insertions: ins, reference: n, rate: n ? cost / n : null }
}

export function referenceText(transcription: string): string {
  return stripRiddleAnswer(transcription || '')
}

export function wordErrors(reference: string, hypothesis: string): ErrorCounts {
  return alignErrors(wordTokens(referenceText(reference)), wordTokens(hypothesis))
}

export function charErrors(reference: string, hypothesis: string): ErrorCounts {
  const chars = (t: string) => Array.from(wordTokens(t).join(' '))
  return alignErrors(chars(referenceText(reference)), chars(hypothesis))
}

/** Corpus-level rate: total errors ÷ total reference length (not the mean of per-item rates). */
export function pooled(items: ErrorCounts[]): ErrorCounts {
  const sum = (k: keyof Omit<ErrorCounts, 'rate'>) => items.reduce((s, x) => s + x[k], 0)
  const ref = sum('reference')
  const errs = sum('substitutions') + sum('deletions') + sum('insertions')
  return { substitutions: sum('substitutions'), deletions: sum('deletions'), insertions: sum('insertions'), reference: ref, rate: ref ? errs / ref : null }
}
