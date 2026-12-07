// Keyword repository (RuleTerm table): per-term metadata for genre and theme rules.
//
// The rule's JSON lists remain what scoring reads. syncRuleTerms() keeps one RuleTerm row per listed
// term; terms removed from a rule keep their row with inRule = false (history is never deleted).
// listRuleTerms() adds figures computed from the data at read time, so they cannot drift:
//   - which evaluation profiles exclude the term (label term / corpus-tuned / strict-only)
//   - how many verified archive entries contain it, and of which genres (a term that occurs only in
//     entries of its own genre was very likely written from those entries)

import { prisma } from '../database/prisma'
import { FALLBACK_RULE_SET } from './rules'
import { ruleRowToRule } from './ruleStore'
import { normalizeToken } from '../text/normalize'
import { stripRiddleAnswer } from './textCleaning'

export const TERM_LANGUAGES = ['MANOBO', 'ENGLISH', 'BISAYA', 'UNSPECIFIED'] as const
export const TERM_PROVENANCE = ['FRAMEWORK_LITERATURE', 'DISCOVERED_FROM_ENTRIES', 'ADMIN_ADDED', 'NOT_RECORDED'] as const
export type TermProvenance = (typeof TERM_PROVENANCE)[number]

type TermType = 'keyword' | 'phrase' | 'context'
const LISTS: [TermType, 'keywords' | 'phrases' | 'contextClues'][] = [['keyword', 'keywords'], ['phrase', 'phrases'], ['context', 'contextClues']]

const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
const boundary = (term: string) => new RegExp(`(?<![\\p{L}\\p{N}])${esc(term.trim())}(?![\\p{L}\\p{N}])`, 'iu')

interface ArchiveText { id: string; genre: string; transcription: string; translation: string }

async function archiveTexts(): Promise<ArchiveText[]> {
  const rows = await prisma.literatureEntry.findMany({
    where: { reviewStatus: 'VERIFIED' },
    select: { id: true, genre: true, verifiedGenre: true, transcription: true, translation: true },
  })
  // riddle answers are removed before rules are scored, so they are removed here too
  return rows.map(r => ({ id: r.id, genre: r.verifiedGenre || r.genre, transcription: stripRiddleAnswer(r.transcription || ''), translation: stripRiddleAnswer(r.translation || '') }))
}

/** Language from where the term occurs in the archive (or the Manobo lexicon); UNSPECIFIED when unclear. */
export function detectLanguage(term: string, texts: ArchiveText[], manoboForms: Set<string>): { language: string; basis: string | null } {
  const rx = boundary(term)
  const inT = texts.some(t => rx.test(t.transcription))
  const inE = texts.some(t => rx.test(t.translation))
  const single = !/\s/.test(term.trim())
  if ((inT && !inE) || (single && manoboForms.has(normalizeToken(term)) && !inE)) return { language: 'MANOBO', basis: 'DETECTED_FROM_ARCHIVE' }
  if (inE && !inT) return { language: 'ENGLISH', basis: 'DETECTED_FROM_ARCHIVE' }
  return { language: 'UNSPECIFIED', basis: null }
}

/**
 * Brings RuleTerm rows in step with the rules' lists. New rows get `provenanceForNew`
 * (NOT_RECORDED for the initial backfill, ADMIN_ADDED for edits, DISCOVERED_FROM_ENTRIES for
 * terms approved from rule discovery). Never throws: the rule edit has already been saved.
 */
export async function syncRuleTerms(ruleIds?: string[], provenanceForNew: TermProvenance = 'ADMIN_ADDED'): Promise<{ created: number; reactivated: number; retired: number }> {
  const out = { created: 0, reactivated: 0, retired: 0 }
  try {
    const rules = (await prisma.classificationRule.findMany({ where: { type: { in: ['GENRE', 'THEME'] }, ...(ruleIds ? { id: { in: ruleIds } } : {}) } })).map(ruleRowToRule)
    const existing = await prisma.ruleTerm.findMany({ where: { ruleId: { in: rules.map(r => r.id) } } })
    const key = (ruleId: string, termType: string, term: string) => `${ruleId}|${termType}|${term}`
    const byKey = new Map(existing.map(e => [key(e.ruleId, e.termType, e.term), e]))

    let texts: ArchiveText[] | null = null
    let manoboForms: Set<string> | null = null
    const ensureDetection = async () => {
      if (texts) return
      texts = await archiveTexts()
      const lex = await prisma.lexiconEntry.findMany({ where: { isActive: true, kind: { in: ['WORD', 'WEBONARY', 'DIALECT_VARIANT'] } }, select: { manobo: true } })
      manoboForms = new Set(lex.map(l => normalizeToken(l.manobo)).filter(Boolean))
    }

    const creates: any[] = []
    const keep = new Set<string>()
    for (const r of rules) {
      for (const [termType, list] of LISTS) {
        for (const raw of r[list]) {
          const term = raw.trim()
          if (!term) continue
          const k = key(r.id, termType, term)
          if (keep.has(k)) continue
          keep.add(k)
          const row = byKey.get(k)
          if (!row) {
            await ensureDetection()
            const lang = detectLanguage(term, texts!, manoboForms!)
            creates.push({ ruleId: r.id, ruleType: r.type, value: r.value, term, termType, language: lang.language, languageBasis: lang.basis, provenance: provenanceForNew })
          } else if (!row.inRule || row.value !== r.value) {
            await prisma.ruleTerm.update({ where: { id: row.id }, data: { inRule: true, value: r.value } })
            if (!row.inRule) out.reactivated++
          }
        }
      }
    }
    for (let i = 0; i < creates.length; i += 500) {
      const res = await prisma.ruleTerm.createMany({ data: creates.slice(i, i + 500), skipDuplicates: true })
      out.created += res.count
    }
    const retire = existing.filter(e => e.inRule && !keep.has(key(e.ruleId, e.termType, e.term))).map(e => e.id)
    if (retire.length) out.retired = (await prisma.ruleTerm.updateMany({ where: { id: { in: retire } }, data: { inRule: false } })).count
  } catch (err: any) {
    console.warn('[RuleTerms] sync failed:', err?.message || err)
  }
  return out
}

export interface RuleTermView {
  id: string
  ruleId: string
  ruleType: string
  value: string
  term: string
  termType: string
  language: string
  languageBasis: string | null
  provenance: string
  citation: string | null
  notes: string | null
  inRule: boolean
  updatedAt: Date
  /** LABEL_TERM: a genre name/citation; CORPUS_TUNED: tuned to one archive entry; STRICT_ONLY: excluded only by the strict profile */
  exclusion: 'LABEL_TERM' | 'CORPUS_TUNED' | 'STRICT_ONLY' | null
  activeIn: { full: boolean; frameworkOnly: boolean; frameworkStrict: boolean }
  archive: { entries: number; inTranscription: number; inTranslation: number; genres: Record<string, number>; onlyOwnGenre: boolean }
}

export async function listRuleTerms(): Promise<RuleTermView[]> {
  const [rows, texts] = await Promise.all([prisma.ruleTerm.findMany({ orderBy: [{ ruleType: 'asc' }, { value: 'asc' }, { termType: 'asc' }, { term: 'asc' }] }), archiveTexts()])
  const ex = FALLBACK_RULE_SET.exclusions
  const n = (t: string) => t.toLowerCase().trim()
  const label = new Set(ex.genreNameTerms.map(n))
  const tuned = new Set(ex.corpusTunedTerms.map(n))
  const strict = new Set(ex.strictCorpusTerms.map(n))
  return rows.map(r => {
    const t = n(r.term)
    const exclusion = label.has(t) ? 'LABEL_TERM' : tuned.has(t) ? 'CORPUS_TUNED' : strict.has(t) ? 'STRICT_ONLY' : null
    const rx = boundary(r.term)
    const hits = texts.filter(x => rx.test(x.transcription) || rx.test(x.translation))
    const genres: Record<string, number> = {}
    hits.forEach(h => { genres[h.genre] = (genres[h.genre] || 0) + 1 })
    return {
      ...r,
      exclusion,
      activeIn: { full: true, frameworkOnly: exclusion === null || exclusion === 'STRICT_ONLY', frameworkStrict: exclusion === null },
      archive: {
        entries: hits.length,
        inTranscription: texts.filter(x => rx.test(x.transcription)).length,
        inTranslation: texts.filter(x => rx.test(x.translation)).length,
        genres,
        onlyOwnGenre: r.ruleType === 'GENRE' && hits.length > 0 && Object.keys(genres).every(g => g === r.value),
      },
    }
  })
}
