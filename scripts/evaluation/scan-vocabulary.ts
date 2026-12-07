// Scans every archive entry (Manobo title + transcription) into the pending-vocabulary queue and
// prints a summary of the queue. Same code path as the admin "Scan archive" button (scanEntries).
// Nothing is added to the lexicon: every candidate stays PENDING until an administrator reviews it.
// Run: npm run scan:vocabulary            (with the Bible attestation check; slow on a home connection)
//      npm run scan:vocabulary -- --no-bible
import 'dotenv/config'
import { prisma } from '../../lib/database/prisma'
import { scanEntries } from '../../lib/lexicon/vocabularyStore'
import { recordAudit } from '../../lib/audit/auditLog'

async function main() {
  const withBible = !process.argv.includes('--no-bible')
  const t0 = Date.now()
  const summary = await scanEntries(undefined, { withBible })
  await recordAudit({ action: 'SCAN', entityType: 'PendingVocabulary', summary: `Archive vocabulary scan (script): ${summary.created} new, ${summary.updated} updated`, after: summary, actor: 'script' })
  console.log(`Scan finished in ${((Date.now() - t0) / 1000).toFixed(1)} s (Bible attestation check: ${withBible ? 'on' : 'off'})`)
  console.log(JSON.stringify(summary, null, 2))

  const byStatus = await prisma.pendingVocabulary.groupBy({ by: ['status'], _count: { _all: true } })
  const total = await prisma.pendingVocabulary.count()
  const attested = await prisma.pendingVocabulary.count({ where: { bibleAttested: true } })
  const withDupes = await prisma.pendingVocabulary.count({ where: { NOT: { possibleDuplicates: '[]' } } })
  console.log('\nQueue')
  console.log(`  total rows: ${total}`)
  byStatus.forEach(s => console.log(`  ${s.status}: ${s._count._all}`))
  console.log(`  attested in the Bible corpus: ${attested}`)
  console.log(`  with possible-duplicate hints: ${withDupes}`)

  const top = await prisma.pendingVocabulary.findMany({ orderBy: [{ occurrences: 'desc' }, { normalized: 'asc' }], take: 25, select: { word: true, occurrences: true, contexts: true, possibleDuplicates: true, bibleAttested: true } })
  console.log('\nMost frequent candidates (occurrences / sources / Bible / duplicate hints)')
  for (const r of top) {
    const sources = new Set((JSON.parse(r.contexts || '[]') as { sourceId: string }[]).map(c => c.sourceId)).size
    const dupes = (JSON.parse(r.possibleDuplicates || '[]') as { form: string; reason: string }[]).map(d => `${d.form}(${d.reason})`).join(', ')
    console.log(`  ${r.word.padEnd(18)} ${String(r.occurrences).padStart(3)}  ${String(sources).padStart(2)}  ${r.bibleAttested ? 'yes' : ' - '}  ${dupes}`)
  }
}

main()
  .catch(e => { console.error(e); process.exitCode = 1 })
  .finally(() => prisma.$disconnect())
