// Records literature citations / provenance for genre RuleTerms (approved by the researcher on 2026-12-07).
// Rule: FRAMEWORK_LITERATURE only if every content word of the term occurs in the cited definition passage
// (Table A sources); DISCOVERED_FROM_ENTRIES if the term occurs only in verified entries of its own genre;
// otherwise unchanged. Only rows whose provenance is NOT_RECORDED are touched. --apply writes; default is a dry run.
import 'dotenv/config'
import fs from 'fs'
import { prisma } from 'C:/Users/admin/Downloads/ManoboLit-Archive1/lib/database/prisma'
import { recordAudit } from 'C:/Users/admin/Downloads/ManoboLit-Archive1/lib/audit/auditLog'
const S = 'C:/Users/admin/AppData/Local/Temp/claude/s/248906238989/scratchpad/'
const APPLY = process.argv.includes('--apply')
const P: Record<string, [string, string, string][]> = JSON.parse(fs.readFileSync(S + 'passages.json', 'utf8'))
const rows22: any[] = JSON.parse(fs.readFileSync(S + 'train22.json', 'utf8'))
const STOP = new Set('a an the of and or to in on at by for with is are be it its i am you me my we our they what who how this that so as up never always one has have no but can see'.split(' '))
const norm = (w: string) => w.replace(/(ies)$/, 'y').replace(/(es|s)$/, '')
const words = (t: string) => (t.toLowerCase().match(/[\p{L}]+/gu) || [])
const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
async function retry<T>(f: () => Promise<T>, n = 6): Promise<T> { for (let i = 0; ; i++) { try { return await f() } catch (e) { if (i >= n) throw e } } }
async function main() {
  const terms = await retry(() => prisma.ruleTerm.findMany({ where: { ruleType: 'GENRE' }, orderBy: [{ value: 'asc' }, { term: 'asc' }] }))
  fs.writeFileSync(S + 'ruleterm-genre-before.json', JSON.stringify(terms, null, 1))
  const plan: any[] = []
  for (const t of terms) {
    if (t.provenance !== 'NOT_RECORDED' || !P[t.value]) continue
    const content = words(t.term).filter(w => !STOP.has(w)).map(norm)
    let lit: [string, string] | null = null
    const LABEL = new Set(['riddle', 'proverb', 'folk', 'song', 'folktale', 'tale', 'manobo', 'answer'])
    if (content.length && !content.every(w => LABEL.has(w))) for (const [src, page, text] of P[t.value]) {
      const have = new Set(words(text).map(norm))
      if (content.every(w => have.has(w))) { lit = [src, page]; break }
    }
    const re = new RegExp(`(?<![\\p{L}])${esc(t.term.toLowerCase())}(?![\\p{L}])`, 'u')
    const hits = rows22.filter(r => re.test(`${r.transcription || ''}\n${r.translation || ''}`.toLowerCase()))
    const genres = Array.from(new Set(hits.map(r => r.label)))
    const ownOnly = hits.length > 0 && genres.every(g => g === t.value)
    if (lit) plan.push({ id: t.id, value: t.value, term: t.term, provenance: 'FRAMEWORK_LITERATURE', citation: `${lit[0]}, ${lit[1]}`,
      notes: `Every content word of the term occurs in the genre description cited (Table A, Chapter 2). Recorded 2026-12-07.${hits.length ? ` Also occurs in ${hits.length} verified entr${hits.length > 1 ? 'ies' : 'y'} (${genres.join(', ')}).` : ''}` })
    else if (ownOnly) plan.push({ id: t.id, value: t.value, term: t.term, provenance: 'DISCOVERED_FROM_ENTRIES', citation: null,
      notes: `Occurs only in verified entries of its own genre (${hits.length} entr${hits.length > 1 ? 'ies' : 'y'}); no literature source recorded. Recorded 2026-12-07.` })
  }
  fs.writeFileSync(S + 'cite-plan.json', JSON.stringify(plan, null, 1))
  const by = (p: string) => plan.filter(x => x.provenance === p)
  console.log('genre terms', terms.length, '| NOT_RECORDED in the 4 archive genres', terms.filter(t => t.provenance === 'NOT_RECORDED' && P[t.value]).length)
  for (const p of ['FRAMEWORK_LITERATURE', 'DISCOVERED_FROM_ENTRIES']) {
    console.log(`\n${p}: ${by(p).length}`)
    for (const v of ['RIDDLE', 'PROVERB', 'FOLKTALE', 'SONG']) console.log(`  ${v}: ${by(p).filter(x => x.value === v).map(x => x.term + (x.citation ? ' [' + x.citation.split(', ').pop() + ']' : '') + (x.provenance === 'FRAMEWORK_LITERATURE' && /Also occurs/.test(x.notes) ? ' {in entries}' : '')).join('; ')}`)
  }
  if (!APPLY) { console.log('\nDry run: nothing written.'); return }
  let n = 0
  for (const x of plan) {
    const before = await retry(() => prisma.ruleTerm.findUnique({ where: { id: x.id } }))
    if (!before || before.provenance !== 'NOT_RECORDED') continue
    const after = await retry(() => prisma.ruleTerm.update({ where: { id: x.id }, data: { provenance: x.provenance, citation: x.citation, notes: x.notes } }))
    await retry(() => recordAudit({ action: 'UPDATE', entityType: 'RuleTerm', entityId: x.id, summary: `Recorded provenance of "${after.term}" (${after.ruleId}): ${x.provenance}${x.citation ? ' — ' + x.citation : ''}`, before, after, actor: 'researcher (scripted, approved 2026-12-07)' } as any))
    n++
  }
  console.log('\nUpdated', n, 'terms')
  await prisma.$disconnect()
}
main().catch(e => { console.error('ERROR', String(e.message).split('\n').slice(-2).join(' ')); process.exit(1) })
