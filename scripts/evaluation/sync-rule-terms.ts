// Backfills the keyword repository (RuleTerm) from the genre/theme rules and summarises the terms.
// New rows get provenance NOT_RECORDED: the per-term source was never stored, so it is not guessed.
// Run: npx ts-node -P scripts/evaluation/tsconfig.json scripts/evaluation/sync-rule-terms.ts
import 'dotenv/config'
import { prisma } from '../../lib/database/prisma'
import { syncRuleTerms, listRuleTerms } from '../../lib/classification/ruleTerms'
import { recordAudit } from '../../lib/audit/auditLog'

async function main() {
  const r = await syncRuleTerms(undefined, 'NOT_RECORDED')
  await recordAudit({ action: 'UPDATE', entityType: 'RuleTerm', summary: `Keyword repository backfill (script): ${r.created} new, ${r.reactivated} restored, ${r.retired} retired`, after: r, actor: 'script' })
  console.log('sync:', JSON.stringify(r))
  const terms = (await listRuleTerms()).filter(t => t.inRule)
  const count = (f: (t: (typeof terms)[number]) => string) => terms.reduce((m, t) => ({ ...m, [f(t)]: (m[f(t)] || 0) + 1 }), {} as Record<string, number>)
  console.log(`terms in rules: ${terms.length}`)
  console.log('by rule type:', JSON.stringify(count(t => t.ruleType)))
  console.log('by language (detected from the archive):', JSON.stringify(count(t => t.language)))
  console.log('by provenance:', JSON.stringify(count(t => t.provenance)))
  console.log('by evaluation exclusion:', JSON.stringify(count(t => t.exclusion || 'none')))
  const g = terms.filter(t => t.ruleType === 'GENRE')
  const inArchive = g.filter(t => t.archive.entries > 0)
  console.log(`\nGENRE terms: ${g.length}; occurring in at least one verified entry: ${inArchive.length}`)
  console.log(`  of those, occurring ONLY in entries of the rule's own genre: ${inArchive.filter(t => t.archive.onlyOwnGenre).length}`)
  console.log(`  …and still used by the strict profile: ${inArchive.filter(t => t.archive.onlyOwnGenre && t.activeIn.frameworkStrict).length}`)
  console.log(`  …and still used by the production (framework-only) profile: ${inArchive.filter(t => t.archive.onlyOwnGenre && t.activeIn.frameworkOnly).length}`)
  for (const v of Array.from(new Set(g.map(t => t.value))).sort()) {
    const own = inArchive.filter(t => t.value === v && t.archive.onlyOwnGenre && t.activeIn.frameworkOnly)
    console.log(`  ${v.padEnd(9)} production terms found only in ${v} entries: ${own.map(t => `${t.term}(${t.archive.entries})`).join(', ') || '—'}`)
  }
}
main().catch(e => { console.error(e); process.exitCode = 1 }).finally(() => prisma.$disconnect())
