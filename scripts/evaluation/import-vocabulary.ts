// Imports a word list from a cited source into the PENDING vocabulary queue (never into the lexicon).
//
//   npm run import:vocabulary -- --file list.csv --source-id field-list-bunawan-2025 \
//     --citation "Full reference of the source" --licence "CC BY-NC 4.0 / written permission of …" \
//     --by "Name of the person importing" [--dry-run | --rollback-test]
//
// File: CSV with a header row, or JSON (an array of objects). Columns (any of the aliases):
//   manobo|word|headword (required), english|gloss, bisaya|cebuano, definition|meaning,
//   pos|partOfSpeech, dialect|variety, example, ref|page|entry
//
// --dry-run        prints the plan; no database writes
// --rollback-test  performs the writes inside a transaction, checks them, then rolls everything back
// (no flag)        writes to the pending queue and records an IMPORT entry in the audit log
import 'dotenv/config'
import fs from 'fs'
import path from 'path'
import crypto from 'crypto'
import { prisma } from '../../lib/database/prisma'
import { normalizeToken } from '../../lib/text/normalize'
import { getLexicon } from '../../lib/translation/lexiconStore'
import { planImport, applyImport, validateSource, summarisePlan, parseCsv, toImportRow, ImportSource } from '../../lib/lexicon/importer'
import { recordAudit } from '../../lib/audit/auditLog'

const args = process.argv.slice(2)
const arg = (name: string) => { const i = args.indexOf(name); return i >= 0 ? args[i + 1] : undefined }
const DRY = args.includes('--dry-run')
const ROLLBACK = args.includes('--rollback-test')

class Rollback extends Error { constructor(public result: unknown) { super('rollback') } }

async function main() {
  const file = arg('--file')
  const src: ImportSource = { id: arg('--source-id') || '', citation: arg('--citation') || '', licence: arg('--licence') || '', importedBy: arg('--by') || '' }
  const errors = [...(file ? [] : ['--file is required']), ...validateSource(src)]
  if (errors.length) { console.error('Cannot import:\n  ' + errors.join('\n  ')); process.exit(2) }

  const raw = fs.readFileSync(path.resolve(file!), 'utf8')
  const sha = crypto.createHash('sha256').update(raw).digest('hex')
  const records: Record<string, unknown>[] = file!.toLowerCase().endsWith('.json') ? JSON.parse(raw) : parseCsv(raw)
  const rows = records.map(toImportRow)
  console.log(`File ${path.basename(file!)} (sha256 ${sha.slice(0, 16)}…): ${rows.length} rows. Source "${src.id}": ${src.citation}`)
  console.log(`Licence/permission: ${src.licence}. Imported by: ${src.importedBy}. Mode: ${DRY ? 'dry run' : ROLLBACK ? 'rollback test' : 'WRITE'}`)

  const [lex, pending] = await Promise.all([
    prisma.lexiconEntry.findMany({ where: { isActive: true, verificationStatus: { in: ['BASELINE', 'APPROVED'] } }, select: { id: true, kind: true, manobo: true, root: true, english: true, bisaya: true } }),
    prisma.pendingVocabulary.findMany({ select: { id: true, normalized: true, status: true } }),
  ])
  const ctx = {
    lexicon: lex.filter(l => !['PREFIX', 'SUFFIX', 'PHRASE'].includes(l.kind)),
    prefixes: lex.filter(l => l.kind === 'PREFIX').map(l => normalizeToken(l.manobo)).filter(Boolean),
    suffixes: lex.filter(l => l.kind === 'SUFFIX').map(l => normalizeToken(l.manobo)).filter(Boolean),
    pending,
  }
  const plan = planImport(rows, ctx)
  const sum = summarisePlan(plan)
  console.log('\nPlan:', JSON.stringify(sum))
  for (const p of plan) {
    const extra =
      p.action === 'ALREADY_IN_LEXICON' ? ` lexicon: ${p.lexiconGlosses!.join(' | ')}${p.glossDiffers ? '  ← source gloss differs, compare manually' : ''}`
      : p.reason ? ` ${p.reason}` : ''
    const hints = p.hints.length ? `  hints: ${p.hints.map(h => `${h.form} (${h.reason.toLowerCase()} ${h.similarity})`).join(', ')}` : ''
    console.log(`  row ${String(p.row).padStart(4)}  ${p.action.padEnd(18)} ${p.manobo}${extra}${hints}`)
  }
  if (DRY) { console.log('\nDry run: nothing written.'); return }

  const attested = (await getLexicon()).attested
  if (ROLLBACK) {
    const before = await prisma.pendingVocabulary.count()
    try {
      await prisma.$transaction(async tx => {
        const r = await applyImport(tx, plan, src, { attested })
        const withSource = await tx.pendingVocabulary.count({ where: { contexts: { contains: `"sourceId":"${src.id}"` } } })
        const sample = await tx.pendingVocabulary.findFirst({ where: { contexts: { contains: `"sourceId":"${src.id}"` } } })
        throw new Rollback({ ...r, rowsCarryingSourceInsideTx: withSource, sample: sample && { word: sample.word, proposedEnglish: sample.proposedEnglish, proposedBisaya: sample.proposedBisaya, reviewNotes: sample.reviewNotes, contexts: JSON.parse(sample.contexts), status: sample.status } })
      }, { timeout: 60000 })
    } catch (e) {
      if (!(e instanceof Rollback)) throw e
      console.log('\nInside the transaction:', JSON.stringify(e.result, null, 2))
    }
    const after = await prisma.pendingVocabulary.count()
    const left = await prisma.pendingVocabulary.count({ where: { contexts: { contains: `"sourceId":"${src.id}"` } } })
    console.log(`After rollback: pending rows ${before} → ${after}; rows carrying this source: ${left}`)
    return
  }

  const r = await applyImport(prisma, plan, src, { attested })
  await recordAudit({ action: 'IMPORT', entityType: 'PendingVocabulary', summary: `Imported ${r.created} new and updated ${r.updated} pending words from "${src.citation}"`, after: { source: src, fileSha256: sha, plan: sum, ...r } })
  console.log(`\nWritten: ${r.created} new pending words, ${r.updated} updated. Nothing was added to the lexicon; approve words in Admin → Vocabulary Review.`)
}

main()
  .catch(e => { console.error(e); process.exitCode = 1 })
  .finally(() => prisma.$disconnect())
