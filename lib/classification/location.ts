// Location of a piece, by priority (pure functions; client-safe).
//
//   1. TEXT_MENTION       a place in the gazetteer is named in the lyrics/text (transcription or translation)
//   2. RECORDED_METADATA  the barangay / municipality / province recorded with the entry
//   3. SOURCE_DOCUMENT    a gazetteer place named in the source citation
//   4. otherwise          "Location Not Identified"
//
// Nothing is guessed:
//   - only full place names from the gazetteer (BarangayLocation table: barangay, its aliases,
//     municipality, province) are matched; partial names ('Maria', 'dam') are not;
//   - in the text a name must be written with a capital letter (a proper noun), at word boundaries;
//   - a name that belongs to more than one gazetteer place is reported as ambiguous, not resolved.
// A place named in a song is not necessarily where the song was recorded; the result says which it is.

import type { GazetteerEntry } from '../geo'

export type LocationBasis = 'TEXT_MENTION' | 'RECORDED_METADATA' | 'SOURCE_DOCUMENT' | 'NOT_IDENTIFIED'

export interface LocationCandidate {
  basis: Exclude<LocationBasis, 'NOT_IDENTIFIED'>
  label: string
  /** the words that matched / the recorded value */
  evidence: string
  field?: 'transcription' | 'translation' | 'source' | 'metadata'
  ambiguous?: boolean
}

export interface LocationResolution {
  label: string
  basis: LocationBasis
  explanation: string
  candidates: LocationCandidate[]
}

export const LOCATION_NOT_IDENTIFIED = 'Location Not Identified'

interface PlaceName { name: string; places: string[] }

const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')

function placeLabel(g: GazetteerEntry): string {
  return `Brgy. ${g.barangay}, ${g.municipality}, ${g.province}`
}

/** Every matchable name → the gazetteer place labels it can refer to. */
export function placeNames(gazetteer: GazetteerEntry[]): PlaceName[] {
  const map = new Map<string, Set<string>>()
  const add = (name: string | undefined | null, label: string) => {
    const n = (name || '').trim()
    if (n.length < 3) return
    const key = n.toLowerCase()
    if (!map.has(key)) map.set(key, new Set())
    map.get(key)!.add(label)
  }
  for (const g of gazetteer) {
    for (const n of [g.barangay, ...(g.aliases || [])]) add(n, placeLabel(g))
    add(g.municipality, `${g.municipality}, ${g.province}`)
    add(g.province, g.province)
  }
  return Array.from(map, ([name, places]) => ({ name, places: Array.from(places) })).sort((a, b) => b.name.length - a.name.length)
}

/** Gazetteer names written as proper nouns in `text` (longest names first; overlapping shorter names skipped). */
export function findPlaceMentions(text: string, names: PlaceName[]): { name: string; matched: string; places: string[]; index: number }[] {
  const out: { name: string; matched: string; places: string[]; index: number }[] = []
  const taken: [number, number][] = []
  for (const p of names) {
    const rx = new RegExp(`(?<![\\p{L}\\p{N}])${esc(p.name)}(?![\\p{L}\\p{N}])`, 'giu')
    let m: RegExpExecArray | null
    while ((m = rx.exec(text))) {
      const start = m.index
      const end = start + m[0].length
      if (!/^\p{Lu}/u.test(m[0])) continue // must be capitalised (proper noun)
      if (taken.some(([a, b]) => start < b && end > a)) continue
      taken.push([start, end])
      out.push({ name: p.name, matched: m[0], places: p.places, index: start })
    }
  }
  return out.sort((a, b) => a.index - b.index)
}

export function resolveLocation(
  input: {
    transcription?: string | null
    translation?: string | null
    source?: string | null
    communityLocation?: string | null
    barangay?: string | null
    municipality?: string | null
    province?: string | null
  },
  gazetteer: GazetteerEntry[]
): LocationResolution {
  const names = placeNames(gazetteer)
  const candidates: LocationCandidate[] = []

  for (const field of ['transcription', 'translation'] as const) {
    for (const m of findPlaceMentions(input[field] || '', names)) {
      if (candidates.some(c => c.basis === 'TEXT_MENTION' && c.evidence.toLowerCase() === m.matched.toLowerCase())) continue
      candidates.push({ basis: 'TEXT_MENTION', label: m.places.length === 1 ? m.places[0] : m.matched, evidence: m.matched, field, ambiguous: m.places.length > 1 })
    }
  }

  const recorded = [input.barangay ? `Brgy. ${input.barangay}` : '', input.municipality, input.province].filter(Boolean).join(', ')
  const recordedLabel = recorded || (input.communityLocation || '').trim()
  if (recordedLabel) candidates.push({ basis: 'RECORDED_METADATA', label: recordedLabel, evidence: input.communityLocation?.trim() || recordedLabel, field: 'metadata' })

  for (const m of findPlaceMentions(input.source || '', names)) {
    candidates.push({ basis: 'SOURCE_DOCUMENT', label: m.places.length === 1 ? m.places[0] : m.matched, evidence: m.matched, field: 'source', ambiguous: m.places.length > 1 })
  }

  const usable = candidates.filter(c => !c.ambiguous)
  const pick = (b: LocationCandidate['basis']) => usable.filter(c => c.basis === b)
  const textHits = pick('TEXT_MENTION')
  if (textHits.length) {
    const labels = Array.from(new Set(textHits.map(c => c.label)))
    return {
      label: labels.join('; '),
      basis: 'TEXT_MENTION',
      explanation: `Named in the ${textHits[0].field}: “${textHits.map(c => c.evidence).join('”, “')}”. A place named in the text is not necessarily where the piece was recorded.`,
      candidates,
    }
  }
  const meta = pick('RECORDED_METADATA')[0]
  if (meta) return { label: meta.label, basis: 'RECORDED_METADATA', explanation: 'Recorded with the entry by the researcher (no place is named in the text).', candidates }
  const src = pick('SOURCE_DOCUMENT')
  if (src.length) return { label: src[0].label, basis: 'SOURCE_DOCUMENT', explanation: `Named in the source citation: “${src[0].evidence}”.`, candidates }
  const amb = candidates.filter(c => c.ambiguous)
  return {
    label: LOCATION_NOT_IDENTIFIED,
    basis: 'NOT_IDENTIFIED',
    explanation: amb.length
      ? `“${amb.map(a => a.evidence).join('”, “')}” matches more than one place in the gazetteer, so no location is assigned.`
      : 'No gazetteer place is named in the text, no location is recorded, and the source does not name one.',
    candidates,
  }
}
