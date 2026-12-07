// Pending-vocabulary queue (PendingVocabulary table): scanning texts into the queue and reviewing items.
import { prisma } from '../database/prisma'
import type { Prisma } from '../../src/generated/prisma'
import { getLexicon, getBaseLexicon, invalidateLexiconCache } from '../translation/lexiconStore'
import { normalizeToken } from '../text/normalize'
import { extractCandidates, findPossibleDuplicates, mergeContexts, KnownForm, Candidate, VocabContext } from './vocabulary'
import { recordAudit } from '../audit/auditLog'

export interface ScanSource {
  sourceType: 'ENTRY' | 'RECORDING' | 'MANUAL'
  sourceId: string
  sourceTitle: string
  text: string
}

export type { VocabContext } from './vocabulary'

export interface ScanSummary {
  sourcesScanned: number
  totalWords: number
  knownWords: number
  candidateForms: number
  created: number
  updated: number
}

const parse = <T>(s: string | null | undefined, fallback: T): T => {
  try { return s ? (JSON.parse(s) as T) : fallback } catch { return fallback }
}

async function knownForms(): Promise<{ forms: KnownForm[]; prefixes: string[]; suffixes: string[] }> {
  const rows = await prisma.lexiconEntry.findMany({
    where: { isActive: true, verificationStatus: { in: ['BASELINE', 'APPROVED'] } },
    select: { id: true, kind: true, manobo: true, root: true, english: true, bisaya: true },
  })
  const forms: KnownForm[] = []
  const prefixes: string[] = []
  const suffixes: string[] = []
  for (const r of rows) {
    if (r.kind === 'PREFIX') { prefixes.push(normalizeToken(r.manobo)); continue }
    if (r.kind === 'SUFFIX') { suffixes.push(normalizeToken(r.manobo)); continue }
    if (r.kind === 'PHRASE') continue
    const gloss = [r.english, r.bisaya].filter(Boolean).join(' / ') || undefined
    for (const f of [r.manobo, r.root]) {
      const form = normalizeToken(f || '')
      if (form && !form.includes(' ')) forms.push({ form, lexiconId: r.id, gloss })
    }
  }
  return { forms, prefixes: prefixes.filter(Boolean), suffixes: suffixes.filter(Boolean) }
}

/**
 * Scans the given texts and updates the pending queue. Re-scanning a source replaces that source's
 * earlier contexts, so occurrences are never double counted. Approved/rejected items keep their status.
 */
export async function scanIntoQueue(sources: ScanSource[], { withBible = true } = {}): Promise<ScanSummary> {
  // The Bible attestation index is large; per-entry scans skip it (the admin "scan all" sets it)
  const lex = withBible ? await getLexicon() : await getBaseLexicon()
  const attested = (norm: string) => (lex.attested ? { bibleAttested: lex.attested.has(norm) } : {})
  const summary: ScanSummary = { sourcesScanned: sources.length, totalWords: 0, knownWords: 0, candidateForms: 0, created: 0, updated: 0 }

  // norm → { first candidate, contexts from this scan }
  const scanned = new Map<string, { cand: Candidate; contexts: VocabContext[] }>()
  for (const src of sources) {
    const r = extractCandidates(src.text, lex)
    summary.totalWords += r.totalWords
    summary.knownWords += r.knownWords
    for (const c of r.candidates) {
      const ctx: VocabContext = { sourceType: src.sourceType, sourceId: src.sourceId, sourceTitle: src.sourceTitle, line: c.line, count: c.count }
      const prev = scanned.get(c.normalized)
      if (prev) prev.contexts.push(ctx)
      else scanned.set(c.normalized, { cand: c, contexts: [ctx] })
    }
  }
  summary.candidateForms = scanned.size

  const sourceKeys = new Set(sources.map(s => `${s.sourceType}:${s.sourceId}`))
  const norms = Array.from(scanned.keys())
  // existing rows for the scanned words, plus rows that referenced the scanned sources before
  const existing = await prisma.pendingVocabulary.findMany({
    where: {
      OR: [
        { normalized: { in: norms } },
        ...sources.map(s => ({ contexts: { contains: `"sourceId":"${s.sourceId}"` } })),
      ],
    },
  })
  const pendingForms = await prisma.pendingVocabulary.findMany({ where: { status: 'PENDING' }, select: { id: true, normalized: true } })
  const { forms, prefixes, suffixes } = await knownForms()
  const pendingSet = new Set(pendingForms.map(p => p.normalized))
  // forms already pending carry their id; new candidates from this scan are compared with each other too
  const allForms: KnownForm[] = [
    ...forms,
    ...pendingForms.map(p => ({ form: p.normalized, pendingId: p.id })),
    ...norms.filter(n => !pendingSet.has(n)).map(n => ({ form: n })),
  ]

  const creates: any[] = []
  const updates: { id: string; data: any }[] = []
  const byNorm = new Map(existing.map(e => [e.normalized, e]))

  for (const [norm, { cand, contexts }] of Array.from(scanned.entries())) {
    const row = byNorm.get(norm)
    const dupes = findPossibleDuplicates(norm, (row ? allForms.filter(f => f.pendingId !== row.id) : allForms), prefixes, suffixes)
    if (!row) {
      creates.push({
        word: cand.word || norm,
        normalized: norm,
        occurrences: contexts.reduce((s, c) => s + c.count, 0),
        contexts: JSON.stringify(contexts),
        ...attested(norm),
        possibleDuplicates: JSON.stringify(dupes),
      })
      summary.created++
    } else {
      const merged = mergeContexts(parse<VocabContext[]>(row.contexts, []), sourceKeys, contexts)
      updates.push({
        id: row.id,
        data: {
          contexts: JSON.stringify(merged.contexts),
          occurrences: merged.occurrences,
          ...attested(norm),
          ...(row.status === 'PENDING' ? { possibleDuplicates: JSON.stringify(dupes) } : {}),
        },
      })
      summary.updated++
    }
  }

  // Rows whose word no longer occurs in a re-scanned source: drop that source's context
  for (const row of existing) {
    if (scanned.has(row.normalized)) continue
    const before = parse<VocabContext[]>(row.contexts, [])
    const merged = mergeContexts(before, sourceKeys, [])
    if (merged.contexts.length === before.length) continue
    updates.push({ id: row.id, data: { contexts: JSON.stringify(merged.contexts), occurrences: merged.occurrences } })
    summary.updated++
  }

  // Writes: new words in one multi-row INSERT per 500; updates in small parallel groups.
  // No long transaction (a 100-statement transaction exceeded Prisma's 5 s limit on slow links).
  // Each row is written independently; re-running the scan repairs any partial state, because the
  // merge rule replaces a re-scanned source's contexts instead of adding to them.
  for (let i = 0; i < creates.length; i += 500) {
    await prisma.pendingVocabulary.createMany({ data: creates.slice(i, i + 500), skipDuplicates: true })
  }
  for (let i = 0; i < updates.length; i += 10) {
    await Promise.all(updates.slice(i, i + 10).map(u => prisma.pendingVocabulary.update({ where: { id: u.id }, data: u.data })))
  }
  return summary
}

/** Scans the Manobo text (title + transcription) of archive entries. */
export async function scanEntries(entryIds?: string[], opts: { withBible?: boolean } = {}): Promise<ScanSummary> {
  const entries = await prisma.literatureEntry.findMany({
    where: entryIds ? { id: { in: entryIds } } : {},
    select: { id: true, title: true, manoboTitle: true, transcription: true },
  })
  return scanIntoQueue(entries.map(e => ({
    sourceType: 'ENTRY' as const,
    sourceId: e.id,
    sourceTitle: e.title,
    text: [e.manoboTitle, e.transcription].filter(Boolean).join('\n'),
  })), opts)
}

/** Scan run after an entry is saved (awaited, so it completes on serverless hosts); never fails the save. */
export async function scanEntryForVocabulary(entryId: string): Promise<void> {
  try {
    await scanEntries([entryId], { withBible: false })
  } catch (err: any) {
    console.warn('[Vocabulary] scan failed:', err?.message || err)
  }
}

export interface ApproveInput {
  manobo: string
  english?: string | null
  bisaya?: string | null
  definition?: string | null
  partOfSpeech?: string | null
  dialect?: string | null
  exampleSentence?: string | null
  notes?: string | null
  /** A different meaning of a form already in the lexicon (homonym/polysemy) */
  allowExistingForm?: boolean
}

export class VocabularyError extends Error {
  constructor(message: string, public status = 400, public details?: unknown) { super(message) }
}

/**
 * Approves a pending word into the lexicon. `db` lets a caller run the whole approval inside its own
 * transaction (used by the database tests, which roll it back); by default it runs in a new transaction.
 */
export async function approvePending(id: string, input: ApproveInput, reviewer = 'admin', db?: Prisma.TransactionClient) {
  const c = db ?? prisma
  const item = await c.pendingVocabulary.findUnique({ where: { id } })
  if (!item) throw new VocabularyError('Pending word not found', 404)
  if (item.status !== 'PENDING') throw new VocabularyError(`This word was already ${item.status.toLowerCase()}.`, 409)

  const manobo = (input.manobo || item.word).trim()
  if (!normalizeToken(manobo)) throw new VocabularyError('The Manobo spelling is empty.')
  const english = input.english?.trim() || null
  const bisaya = input.bisaya?.trim() || null
  const definition = input.definition?.trim() || null
  if (!english && !bisaya && !definition) {
    throw new VocabularyError('Give at least an English or Bisaya translation, or a definition, before approving.')
  }

  // Duplicate prevention: same normalised form already in the lexicon
  const norm = normalizeToken(manobo)
  const sameForm = (await c.lexiconEntry.findMany({
    where: { kind: { in: ['WORD', 'WEBONARY'] }, isActive: true },
    select: { id: true, manobo: true, english: true, bisaya: true },
  })).filter(r => normalizeToken(r.manobo) === norm)
  if (sameForm.length && !input.allowExistingForm) {
    throw new VocabularyError(
      `"${manobo}" is already in the lexicon. Approve it as another meaning only if the meaning differs.`,
      409,
      sameForm
    )
  }

  const contexts = parse<VocabContext[]>(item.contexts, [])
  const sources = Array.from(new Set(contexts.map(c => c.sourceTitle))).slice(0, 5)
  const last = await c.lexiconEntry.aggregate({ _max: { sortOrder: true } })
  const now = new Date()

  const write = async (tx: Prisma.TransactionClient) => {
    const row = await tx.lexiconEntry.create({
      data: {
        kind: 'WORD',
        manobo,
        english,
        bisaya,
        definition,
        partOfSpeech: input.partOfSpeech?.trim() || null,
        dialect: input.dialect?.trim() || null,
        // a line from an imported word list is a listing, not a usage example
        exampleSentence: input.exampleSentence?.trim() || contexts.find(c => c.sourceType !== 'IMPORT')?.line || null,
        notes: input.notes?.trim() || null,
        reference: sources.join('; ') || null,
        source: `Vocabulary review (found in: ${sources.join('; ') || 'manual entry'})`,
        group: 'Reviewed additions',
        collection: 'REVIEWED_ADDITION',
        verificationStatus: 'APPROVED',
        reviewedBy: reviewer,
        reviewedAt: now,
        sortOrder: (last._max.sortOrder ?? 0) + 1,
      },
    })
    await tx.pendingVocabulary.update({
      where: { id },
      data: {
        status: 'APPROVED',
        approvedLexiconId: row.id,
        proposedEnglish: english,
        proposedBisaya: bisaya,
        proposedDefinition: definition,
        proposedPos: input.partOfSpeech?.trim() || null,
        proposedDialect: input.dialect?.trim() || null,
        reviewedBy: reviewer,
        reviewedAt: now,
        reviewNotes: input.notes?.trim() || null,
      },
    })
    return row
  }
  const lexRow = db ? await write(db) : await prisma.$transaction(write, { timeout: 15000 })

  if (!db) invalidateLexiconCache()
  await recordAudit({ action: 'APPROVE', entityType: 'PendingVocabulary', entityId: id, summary: `Approved "${manobo}" into the lexicon (${english || bisaya || definition})`, before: item, after: lexRow }, c)
  return lexRow
}

export async function rejectPending(id: string, notes: string | null, reviewer = 'admin', db?: Prisma.TransactionClient) {
  const c = db ?? prisma
  const item = await c.pendingVocabulary.findUnique({ where: { id } })
  if (!item) throw new VocabularyError('Pending word not found', 404)
  if (item.status !== 'PENDING') throw new VocabularyError(`This word was already ${item.status.toLowerCase()}.`, 409)
  const row = await c.pendingVocabulary.update({
    where: { id },
    data: { status: 'REJECTED', reviewedBy: reviewer, reviewedAt: new Date(), reviewNotes: notes?.trim() || null },
  })
  await recordAudit({ action: 'REJECT', entityType: 'PendingVocabulary', entityId: id, summary: `Rejected "${item.word}"${notes ? `: ${notes}` : ''}`, before: item, after: row }, c)
  return row
}

/** Saves reviewer edits (spelling, proposed translations) without approving. */
export async function updatePending(id: string, data: Partial<Record<'word' | 'proposedEnglish' | 'proposedBisaya' | 'proposedDefinition' | 'proposedPos' | 'proposedDialect' | 'reviewNotes', string | null>>) {
  const item = await prisma.pendingVocabulary.findUnique({ where: { id } })
  if (!item) throw new VocabularyError('Pending word not found', 404)
  const clean = Object.fromEntries(Object.entries(data).map(([k, v]) => [k, typeof v === 'string' ? v.trim() || null : null]))
  if ('word' in clean && !clean.word) throw new VocabularyError('The spelling cannot be empty.')
  const row = await prisma.pendingVocabulary.update({ where: { id }, data: clean as any })
  await recordAudit({ action: 'UPDATE', entityType: 'PendingVocabulary', entityId: id, summary: `Edited pending word "${item.word}"`, before: item, after: row })
  return row
}

/** Figures for the lexicon dashboard (all counted from the database). */
export async function lexiconStats() {
  const [byKind, baselineRows, pendingByStatus, recent, sources] = await Promise.all([
    prisma.lexiconEntry.groupBy({ by: ['kind', 'verificationStatus', 'collection'], where: { isActive: true }, _count: { _all: true } }),
    prisma.lexiconEntry.findMany({ where: { collection: 'BASELINE_266' }, select: { manobo: true } }),
    prisma.pendingVocabulary.groupBy({ by: ['status'], _count: { _all: true } }),
    prisma.lexiconEntry.findMany({
      where: { verificationStatus: 'APPROVED', collection: 'REVIEWED_ADDITION' },
      orderBy: { reviewedAt: 'desc' },
      take: 10,
      select: { id: true, manobo: true, english: true, bisaya: true, reviewedBy: true, reviewedAt: true, source: true },
    }),
    prisma.lexiconEntry.groupBy({ by: ['source'], where: { isActive: true, kind: { in: ['WORD', 'WEBONARY'] } }, _count: { _all: true } }),
  ])
  const wordRows = await prisma.lexiconEntry.findMany({
    where: { isActive: true, kind: { in: ['WORD', 'WEBONARY'] }, verificationStatus: { in: ['BASELINE', 'APPROVED'] } },
    select: { manobo: true },
  })
  const distinct = (rows: { manobo: string }[]) => new Set(rows.map(r => normalizeToken(r.manobo)).filter(Boolean)).size
  const pending = Object.fromEntries(pendingByStatus.map(p => [p.status, p._count._all]))
  const reviewedAdditions = byKind.filter(k => k.collection === 'REVIEWED_ADDITION').reduce((s, k) => s + k._count._all, 0)
  return {
    lexicon: {
      wordRows: wordRows.length,
      distinctWordForms: distinct(wordRows),
      byKind: byKind.map(k => ({ kind: k.kind, verificationStatus: k.verificationStatus, collection: k.collection, count: k._count._all })),
    },
    baseline266: { rows: baselineRows.length, distinctForms: distinct(baselineRows) },
    reviewedAdditions,
    queue: { pending: pending.PENDING || 0, approved: pending.APPROVED || 0, rejected: pending.REJECTED || 0 },
    sources: sources.map(s => ({ source: s.source || '(not recorded)', count: s._count._all })).sort((a, b) => b.count - a.count),
    recentAdditions: recent,
    definitions: {
      wordRows: 'Active WORD + WEBONARY lexicon rows with status BASELINE or APPROVED (one row per meaning).',
      distinctWordForms: 'Distinct normalised Manobo spellings among those rows.',
      baseline266: 'Rows of the original lexicon (158 SIL Webonary + 108 archive words) tagged BASELINE_266.',
    },
  }
}
