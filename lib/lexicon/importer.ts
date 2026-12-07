// Import of word lists from a cited source (dictionary, field word list) into the PENDING vocabulary queue.
//
// Nothing is written to the lexicon: every imported word waits for the normal admin approval
// (Vocabulary Review), where the glosses given by the source are pre-filled as proposals.
// Every row carries its source: citation, licence/permission statement, who imported it and when.
//
// planImport() is pure (unit-tested); applyImport() writes the plan. Re-importing the same source
// replaces that source's earlier contexts, so it never double counts.

import { normalizeToken } from '../text/normalize'
import { findPossibleDuplicates, mergeContexts, isValidCandidate, KnownForm, DuplicateHint, VocabContext } from './vocabulary'

export interface ImportRow {
  manobo: string
  english?: string
  bisaya?: string
  definition?: string
  partOfSpeech?: string
  dialect?: string
  example?: string
  /** where in the source (page, entry number) */
  ref?: string
}

export interface ImportSource {
  /** short identifier, e.g. "sil-webonary-2024" (lower case, digits, hyphens) */
  id: string
  /** full citation of the source */
  citation: string
  /** licence or permission under which the list may be used */
  licence: string
  importedBy: string
}

export type ImportAction =
  | 'NEW_PENDING' // new word → new pending row
  | 'ADD_TO_PENDING' // already pending → source added to its evidence
  | 'ADDITIONAL_SENSE' // same word again in this file → added to the first row as another sense
  | 'ALREADY_IN_LEXICON' // not queued; listed so a reviewer can compare the glosses
  | 'ALREADY_DECIDED' // a pending row with this word was approved or rejected before
  | 'INVALID'

export interface PlanItem {
  row: number // 1-based row number in the file
  manobo: string
  normalized: string
  action: ImportAction
  reason?: string
  pendingId?: string
  lexiconGlosses?: string[]
  /** for ALREADY_IN_LEXICON: the source's English gloss is not among the lexicon's glosses */
  glossDiffers?: boolean
  hints: DuplicateHint[]
  /** senses of this word in the file (first row + ADDITIONAL_SENSE rows) */
  senses: ImportRow[]
}

export interface PlanContext {
  lexicon: { id: string; manobo: string; root?: string | null; english?: string | null; bisaya?: string | null }[]
  prefixes: string[]
  suffixes: string[]
  pending: { id: string; normalized: string; status: string }[]
}

export function validateSource(src: Partial<ImportSource>): string[] {
  const errors: string[] = []
  if (!src.id || !/^[a-z0-9][a-z0-9-]{1,60}$/.test(src.id)) errors.push('source id: lower-case letters, digits and hyphens (e.g. "field-list-bunawan-2025")')
  if (!src.citation || src.citation.trim().length < 10) errors.push('citation: the full reference of the source is required')
  if (!src.licence || src.licence.trim().length < 3) errors.push('licence: state the licence or the permission obtained')
  if (!src.importedBy || !src.importedBy.trim()) errors.push('importedBy: who is importing the list')
  return errors
}

const gloss = (r: ImportRow) => [r.english, r.bisaya].filter(x => x && x.trim()).join(' / ') || r.definition || ''

export function planImport(rows: ImportRow[], ctx: PlanContext): PlanItem[] {
  const lexByNorm = new Map<string, PlanContext['lexicon']>()
  const known: KnownForm[] = []
  for (const l of ctx.lexicon) {
    for (const f of [l.manobo, l.root]) {
      const n = normalizeToken(f || '')
      if (!n) continue
      if (!lexByNorm.has(n)) lexByNorm.set(n, [])
      if (!lexByNorm.get(n)!.includes(l)) lexByNorm.get(n)!.push(l)
      known.push({ form: n, lexiconId: l.id, gloss: [l.english, l.bisaya].filter(Boolean).join(' / ') || undefined })
    }
  }
  const pendingByNorm = new Map(ctx.pending.map(p => [p.normalized, p]))
  const firstInFile = new Map<string, PlanItem>()
  const items: PlanItem[] = []

  rows.forEach((raw, i) => {
    const r: ImportRow = Object.fromEntries(Object.entries(raw).map(([k, v]) => [k, typeof v === 'string' ? v.trim() : v])) as ImportRow
    const manobo = r.manobo || ''
    const norm = normalizeToken(manobo)
    const base = { row: i + 1, manobo, normalized: norm, hints: [] as DuplicateHint[], senses: [r] }
    if (!manobo) return items.push({ ...base, action: 'INVALID', reason: 'no Manobo form' })
    if (/\s/.test(manobo)) return items.push({ ...base, action: 'INVALID', reason: 'multi-word expression: the word queue takes single words (phrases need their own review)' })
    if (!isValidCandidate(norm)) return items.push({ ...base, action: 'INVALID', reason: 'not a valid word form (fewer than 2 letters or contains digits)' })
    if (!gloss(r)) return items.push({ ...base, action: 'INVALID', reason: 'no English, Bisaya or definition given' })

    const first = firstInFile.get(norm)
    if (first) {
      first.senses.push(r)
      return items.push({ ...base, action: 'ADDITIONAL_SENSE', reason: `added to row ${first.row} as another sense` })
    }

    const inLex = lexByNorm.get(norm)
    if (inLex) {
      const lexEnglish = inLex.map(l => (l.english || '').toLowerCase().trim()).filter(Boolean)
      const item: PlanItem = {
        ...base,
        action: 'ALREADY_IN_LEXICON',
        // a spelling variant row has no gloss of its own: show what it is a spelling of
        lexiconGlosses: inLex.map(l => [l.english, l.bisaya].filter(Boolean).join(' / ') || (l.root && normalizeToken(l.root) !== norm ? `spelling variant of ${l.root} (no gloss)` : normalizeToken(l.manobo) !== norm ? `has the variant spelling ${l.manobo} (no gloss)` : '(no gloss)')),
        // compared only when the lexicon has an English gloss for this form
        glossDiffers: !!r.english && lexEnglish.length > 0 && !lexEnglish.some(e => e === r.english!.toLowerCase() || e.split(/[;,/]/).map(x => x.trim()).includes(r.english!.toLowerCase())),
      }
      firstInFile.set(norm, item)
      return items.push(item)
    }

    const pend = pendingByNorm.get(norm)
    if (pend && pend.status !== 'PENDING') {
      const item: PlanItem = { ...base, action: 'ALREADY_DECIDED', pendingId: pend.id, reason: `this word was ${pend.status.toLowerCase()} in vocabulary review` }
      firstInFile.set(norm, item)
      return items.push(item)
    }
    const item: PlanItem = { ...base, action: pend ? 'ADD_TO_PENDING' : 'NEW_PENDING', pendingId: pend?.id }
    firstInFile.set(norm, item)
    items.push(item)
  })

  // duplicate hints for queued words: against the lexicon, other pending words and the other new words
  const queued = items.filter(i => i.action === 'NEW_PENDING' || i.action === 'ADD_TO_PENDING')
  const forms: KnownForm[] = [
    ...known,
    ...ctx.pending.filter(p => p.status === 'PENDING').map(p => ({ form: p.normalized, pendingId: p.id })),
    ...queued.filter(q => q.action === 'NEW_PENDING').map(q => ({ form: q.normalized })),
  ]
  for (const q of queued) q.hints = findPossibleDuplicates(q.normalized, forms.filter(f => !(q.pendingId && f.pendingId === q.pendingId)), ctx.prefixes, ctx.suffixes)
  return items
}

/** Evidence entries for a queued word: one per sense, attributed to the source. count 0: a listing is not an occurrence in a text. */
export function importContexts(item: PlanItem, src: ImportSource): VocabContext[] {
  return item.senses.map(s => ({
    sourceType: 'IMPORT',
    sourceId: src.id,
    sourceTitle: src.citation,
    line: `${s.manobo}${s.partOfSpeech ? ` (${s.partOfSpeech})` : ''}: ${gloss(s)}${s.example ? ` — e.g. “${s.example}”` : ''}${s.ref ? ` [${s.ref}]` : ''}`,
    count: 0,
  }))
}

export function summarisePlan(items: PlanItem[]): Record<ImportAction, number> {
  const out = { NEW_PENDING: 0, ADD_TO_PENDING: 0, ADDITIONAL_SENSE: 0, ALREADY_IN_LEXICON: 0, ALREADY_DECIDED: 0, INVALID: 0 } as Record<ImportAction, number>
  items.forEach(i => { out[i.action]++ })
  return out
}

const provenanceNote = (src: ImportSource, when: Date) =>
  `Imported from: ${src.citation}. Licence/permission: ${src.licence}. Imported by ${src.importedBy} on ${when.toISOString().slice(0, 10)}.`

/**
 * Writes the plan to the pending queue. `db` is the Prisma client or a transaction client.
 * Proposed glosses are filled only where the pending row has none; nothing is overwritten.
 */
export async function applyImport(db: any, items: PlanItem[], src: ImportSource, opts: { attested?: { has(form: string): boolean }; now?: Date } = {}) {
  const now = opts.now || new Date()
  const note = provenanceNote(src, now)
  const first = (i: PlanItem, k: keyof ImportRow) => i.senses.map(s => s[k]).find(v => v && String(v).trim()) || null
  const created = items.filter(i => i.action === 'NEW_PENDING').map(i => ({
    word: i.manobo,
    normalized: i.normalized,
    occurrences: 0,
    contexts: JSON.stringify(importContexts(i, src)),
    bibleAttested: opts.attested ? opts.attested.has(i.normalized) : false,
    possibleDuplicates: JSON.stringify(i.hints),
    proposedEnglish: first(i, 'english'),
    proposedBisaya: first(i, 'bisaya'),
    proposedDefinition: first(i, 'definition'),
    proposedPos: first(i, 'partOfSpeech'),
    proposedDialect: first(i, 'dialect'),
    reviewNotes: note,
  }))
  let createdCount = 0
  for (let k = 0; k < created.length; k += 500) createdCount += (await db.pendingVocabulary.createMany({ data: created.slice(k, k + 500), skipDuplicates: true })).count

  let updated = 0
  for (const i of items.filter(x => x.action === 'ADD_TO_PENDING')) {
    const row = await db.pendingVocabulary.findUnique({ where: { id: i.pendingId } })
    if (!row || row.status !== 'PENDING') continue
    const prev: VocabContext[] = (() => { try { return JSON.parse(row.contexts || '[]') } catch { return [] } })()
    const merged = mergeContexts(prev, new Set([`IMPORT:${src.id}`]), importContexts(i, src))
    await db.pendingVocabulary.update({
      where: { id: row.id },
      data: {
        contexts: JSON.stringify(merged.contexts),
        occurrences: merged.occurrences,
        possibleDuplicates: JSON.stringify(i.hints),
        proposedEnglish: row.proposedEnglish ?? first(i, 'english'),
        proposedBisaya: row.proposedBisaya ?? first(i, 'bisaya'),
        proposedDefinition: row.proposedDefinition ?? first(i, 'definition'),
        proposedPos: row.proposedPos ?? first(i, 'partOfSpeech'),
        proposedDialect: row.proposedDialect ?? first(i, 'dialect'),
        reviewNotes: row.reviewNotes?.includes(src.citation) ? row.reviewNotes : [row.reviewNotes, note].filter(Boolean).join('\n'),
      },
    })
    updated++
  }
  return { created: createdCount, updated }
}

/** Minimal RFC 4180 CSV parser (quoted fields, doubled quotes, CRLF, BOM). First row = header. */
export function parseCsv(text: string): Record<string, string>[] {
  const rows: string[][] = []
  let field = ''
  let row: string[] = []
  let quoted = false
  const s = text.replace(/^﻿/, '')
  for (let i = 0; i < s.length; i++) {
    const c = s[i]
    if (quoted) {
      if (c === '"' && s[i + 1] === '"') { field += '"'; i++ }
      else if (c === '"') quoted = false
      else field += c
    } else if (c === '"') quoted = true
    else if (c === ',') { row.push(field); field = '' }
    else if (c === '\n' || c === '\r') {
      if (c === '\r' && s[i + 1] === '\n') i++
      row.push(field); field = ''
      if (row.some(x => x !== '')) rows.push(row)
      row = []
    } else field += c
  }
  row.push(field)
  if (row.some(x => x !== '')) rows.push(row)
  if (!rows.length) return []
  const header = rows[0].map(h => h.trim())
  return rows.slice(1).map(r => Object.fromEntries(header.map((h, k) => [h, (r[k] ?? '').trim()])))
}

const COLUMN_ALIASES: Record<keyof ImportRow, string[]> = {
  manobo: ['manobo', 'word', 'headword', 'form'],
  english: ['english', 'gloss', 'gloss_en'],
  bisaya: ['bisaya', 'cebuano', 'gloss_ceb'],
  definition: ['definition', 'meaning'],
  partOfSpeech: ['partofspeech', 'pos', 'part_of_speech'],
  dialect: ['dialect', 'variety'],
  example: ['example', 'examplesentence', 'example_sentence'],
  ref: ['ref', 'page', 'reference', 'entry'],
}

/** Maps a parsed CSV/JSON record with flexible column names to an ImportRow. */
export function toImportRow(rec: Record<string, unknown>): ImportRow {
  const lower = Object.fromEntries(Object.entries(rec).map(([k, v]) => [k.toLowerCase().replace(/\s+/g, ''), v]))
  const out: any = {}
  for (const [key, aliases] of Object.entries(COLUMN_ALIASES)) {
    const hit = aliases.find(a => lower[a] !== undefined && lower[a] !== null && String(lower[a]).trim() !== '')
    if (hit) out[key] = String(lower[hit])
  }
  return out as ImportRow
}
