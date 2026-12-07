// Character offsets of matched rule terms in the ORIGINAL text, for highlighting (pure; client-safe).
// Rules match on normalised text (lower case, descriptors removed); here each matched term is searched
// in the text as the user sees it, with the same Unicode word-boundary rule, case-insensitively.
// A term that cannot be located literally (e.g. it only matched after normalisation) is returned in
// `unlocated` instead of being highlighted at a guessed position.

export interface TermHit {
  term: string
  ruleId: string
  ruleType: 'GENRE' | 'THEME'
  value: string // genre or theme code
  termType: 'keyword' | 'phrase' | 'context'
}

export interface Highlight extends TermHit {
  field: 'transcription' | 'translation'
  start: number
  end: number
}

const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')

export function locateTerms(
  fields: Partial<Record<'transcription' | 'translation', string | null | undefined>>,
  hits: TermHit[]
): { highlights: Highlight[]; unlocated: TermHit[] } {
  const highlights: Highlight[] = []
  const unlocated: TermHit[] = []
  // longer terms first so a phrase wins over a keyword inside it
  const ordered = [...hits].sort((a, b) => b.term.length - a.term.length)
  for (const h of ordered) {
    let found = false
    for (const field of ['transcription', 'translation'] as const) {
      const text = fields[field] || ''
      if (!text) continue
      const rx = new RegExp(`(?<![\\p{L}\\p{N}])${esc(h.term.trim())}(?![\\p{L}\\p{N}])`, 'giu')
      let m: RegExpExecArray | null
      while ((m = rx.exec(text))) {
        const start = m.index
        const end = start + m[0].length
        found = true
        if (highlights.some(x => x.field === field && start < x.end && end > x.start)) continue
        highlights.push({ ...h, field, start, end })
      }
    }
    if (!found) unlocated.push(h)
  }
  highlights.sort((a, b) => (a.field === b.field ? a.start - b.start : a.field.localeCompare(b.field)))
  return { highlights, unlocated }
}

/** Splits a text into plain and highlighted segments (for rendering). */
export function segment(text: string, hl: Highlight[]): { text: string; hit?: Highlight }[] {
  const out: { text: string; hit?: Highlight }[] = []
  let pos = 0
  for (const h of [...hl].sort((a, b) => a.start - b.start)) {
    if (h.start < pos) continue
    if (h.start > pos) out.push({ text: text.slice(pos, h.start) })
    out.push({ text: text.slice(h.start, h.end), hit: h })
    pos = h.end
  }
  if (pos < text.length) out.push({ text: text.slice(pos) })
  return out
}
