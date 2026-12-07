// Database tests (Part 12.4) against the live database, without changing it: every write happens inside an
// interactive transaction that is always rolled back, and the row counts of every touched table are
// compared before and after. Test words are nonsense strings (zzqx…) or are read from the lexicon; no
// Manobo vocabulary or translation is invented.
// Run: npm run test:database
import 'dotenv/config'
import assert from 'assert'
import { prisma } from '../../lib/database/prisma'
import type { Prisma } from '../../src/generated/prisma'
import { approvePending, rejectPending, VocabularyError } from '../../lib/lexicon/vocabularyStore'
import { planImport, applyImport, ImportSource } from '../../lib/lexicon/importer'
import { recordAudit } from '../../lib/audit/auditLog'
import { computeContentHash } from '../../lib/classification/contentHash'
import { normalizeToken } from '../../lib/text/normalize'
import { parseProvenance } from '../../lib/transcription/provenance'
import { buildScoreCard } from '../../lib/classification/decision'
import { serializeScoreCard } from '../../lib/classification/decide'

class Rollback extends Error { constructor() { super('ROLLBACK (intended)') } }
const TAG = 'ZZ-PHASE7-TEST (rolled back)'
const results: { id: string; name: string; ok: boolean; detail: string }[] = []

async function counts() {
  const [entries, classifications, reviews, pending, lexicon, audit, runs, results_] = await Promise.all([
    prisma.literatureEntry.count(), prisma.classification.count(), prisma.classificationReview.count(),
    prisma.pendingVocabulary.count(), prisma.lexiconEntry.count(), prisma.auditLog.count(),
    prisma.evaluationRun.count(), prisma.evaluationResult.count(),
  ])
  return { entries, classifications, reviews, pending, lexicon, audit, runs, results: results_ }
}

async function inRollback(fn: (tx: Prisma.TransactionClient) => Promise<void>) {
  try {
    await prisma.$transaction(async tx => { await fn(tx); throw new Rollback() }, { timeout: 180000, maxWait: 30000 })
  } catch (e) {
    if (!(e instanceof Rollback)) throw e
  }
}

async function check(id: string, name: string, fn: () => Promise<string>) {
  try {
    const detail = await fn()
    results.push({ id, name, ok: true, detail })
    console.log(`  PASS ${id} ${name} — ${detail}`)
  } catch (e: any) {
    results.push({ id, name, ok: false, detail: e?.message || String(e) })
    console.log(`  FAIL ${id} ${name} — ${e?.message || e}`)
  }
}

async function main() {
  const before = await counts()
  console.log('Row counts before:', JSON.stringify(before))

  // One real lexicon form (read only) whose normalised form is not already a pending row: used to show that
  // approval refuses a word that is already in the lexicon.
  const lexForms = await prisma.lexiconEntry.findMany({ where: { kind: { in: ['WORD', 'WEBONARY'] }, isActive: true }, select: { manobo: true }, take: 400 })
  const pendingNorms = new Set((await prisma.pendingVocabulary.findMany({ select: { normalized: true } })).map(p => p.normalized))
  const existingForm = lexForms.map(l => l.manobo).find(m => normalizeToken(m) && !pendingNorms.has(normalizeToken(m)))!

  await inRollback(async tx => {
    // DB1 save and retrieve an entry with transcription provenance
    let entryId = ''
    await check('DB1', 'New entry is saved and retrieved with all fields', async () => {
      const prov = parseProvenance({ transcriptionSource: 'MANUAL_FROM_RECORDING', transcribedBy: 'Phase 7 test', transcribedAt: '2026-12-04' }, true)
      assert.ok('data' in prov)
      const data = {
        title: TAG, type: 'ORAL_LITERATURE', content: 'Synthetic test record for the Phase 7 database tests.',
        transcription: 'zzqx synthetic transcription', translation: 'synthetic translation', source: 'Phase 7 test',
        communityLocation: 'Test', province: 'Test', municipality: 'Test', genre: 'RIDDLE', themes: '["TEST"]', culturalElements: '[]',
        reviewStatus: 'PENDING', ...prov.data,
      }
      const created = await tx.literatureEntry.create({ data: { ...data, contentHash: computeContentHash(data) } })
      entryId = created.id
      const back = await tx.literatureEntry.findUnique({ where: { id: created.id } })
      assert.ok(back)
      for (const [k, v] of Object.entries(data)) assert.deepStrictEqual((back as any)[k], v, k)
      assert.strictEqual(back!.contentHash, computeContentHash(data))
      return `id ${created.id}; ${Object.keys(data).length} fields read back equal, incl. transcriptionSource=${back!.transcriptionSource}`
    })

    // DB2 related records are associated, and removed with the entry (onDelete: Cascade)
    await check('DB2', 'Classification and review rows are linked to their entry and cascade on delete', async () => {
      await tx.classification.create({ data: { entryId, classifiedGenre: 'RIDDLE', classifiedThemes: '[]', confidenceScore: 0.5, rulesApplied: '[]' } })
      await tx.classificationReview.create({ data: { entryId, suggestedGenre: 'RIDDLE', decision: 'CONFIRMED', reviewerId: 'phase7-test', contentHash: 'x' } })
      const withRel = await tx.literatureEntry.findUnique({ where: { id: entryId }, include: { classifications: true, reviews: true } })
      assert.strictEqual(withRel!.classifications.length, 1)
      assert.strictEqual(withRel!.reviews.length, 1)
      await tx.literatureEntry.delete({ where: { id: entryId } })
      const orphans = await tx.classification.count({ where: { entryId } }) + await tx.classificationReview.count({ where: { entryId } })
      assert.strictEqual(orphans, 0)
      return '1 classification + 1 review read through the relation; 0 left after deleting the entry'
    })

    // DB3 duplicate vocabulary is prevented
    let pendingA = '', pendingB = '', pendingC = ''
    await check('DB3', 'Duplicate pending vocabulary is prevented (unique normalised form)', async () => {
      const a = await tx.pendingVocabulary.create({ data: { word: 'Zzqxphaseseven', normalized: 'zzqxphaseseven', contexts: '[]' } })
      pendingA = a.id
      const again = await tx.pendingVocabulary.createMany({ data: [{ word: 'ZZQXPHASESEVEN', normalized: 'zzqxphaseseven' }], skipDuplicates: true })
      assert.strictEqual(again.count, 0)
      assert.strictEqual(await tx.pendingVocabulary.count({ where: { normalized: 'zzqxphaseseven' } }), 1)
      return 'second insert of the same normalised form skipped (0 rows); still 1 row'
    })

    // DB4 administrator approval
    await check('DB4', 'Approval creates an APPROVED lexicon entry, links it, records the reviewer and an audit entry', async () => {
      const row = await approvePending(pendingA, { english: 'synthetic gloss (Phase 7 test)' } as any, 'phase7-test', tx)
      const lex = await tx.lexiconEntry.findUnique({ where: { id: row.id } })
      const pend = await tx.pendingVocabulary.findUnique({ where: { id: pendingA } })
      const audit = await tx.auditLog.findFirst({ where: { entityId: pendingA, action: 'APPROVE' } })
      assert.strictEqual(lex!.verificationStatus, 'APPROVED')
      assert.strictEqual(lex!.reviewedBy, 'phase7-test')
      assert.ok(lex!.reviewedAt)
      assert.strictEqual(lex!.collection, 'REVIEWED_ADDITION')
      assert.strictEqual(pend!.status, 'APPROVED')
      assert.strictEqual(pend!.approvedLexiconId, row.id)
      assert.ok(audit)
      return `lexicon row ${row.id} (APPROVED by phase7-test); pending → APPROVED with approvedLexiconId; audit APPROVE row ${audit!.id}`
    })
    await check('DB5', 'An already decided word cannot be approved again; a word without a meaning cannot be approved', async () => {
      await assert.rejects(approvePending(pendingA, { english: 'x' } as any, 'phase7-test', tx), (e: any) => e instanceof VocabularyError && e.status === 409)
      const b = await tx.pendingVocabulary.create({ data: { word: 'zzqxnomeaning', normalized: 'zzqxnomeaning' } })
      pendingB = b.id
      await assert.rejects(approvePending(pendingB, {} as any, 'phase7-test', tx), (e: any) => e instanceof VocabularyError && /translation, or a definition/.test(e.message))
      return '409 on re-approval; refused without English/Bisaya/definition'
    })
    await check('DB6', 'Approval refuses a form that is already in the lexicon (duplicate prevention)', async () => {
      const c = await tx.pendingVocabulary.create({ data: { word: existingForm, normalized: normalizeToken(existingForm) } })
      pendingC = c.id
      await assert.rejects(approvePending(pendingC, { english: 'synthetic' } as any, 'phase7-test', tx), (e: any) => e instanceof VocabularyError && e.status === 409 && /already in the lexicon/.test(e.message))
      return `form read from the lexicon refused with 409 ("already in the lexicon")`
    })
    await check('DB7', 'Rejection records status, reviewer and an audit entry', async () => {
      const r = await rejectPending(pendingB, 'Phase 7 test', 'phase7-test', tx)
      const audit = await tx.auditLog.findFirst({ where: { entityId: pendingB, action: 'REJECT' } })
      assert.strictEqual(r.status, 'REJECTED'); assert.strictEqual(r.reviewedBy, 'phase7-test'); assert.ok(audit)
      return 'status REJECTED, reviewedBy phase7-test, audit REJECT row present'
    })

    // DB8 source references are preserved by the import pipeline
    await check('DB8', 'Imported words keep their source citation and licence', async () => {
      const src: ImportSource = { id: 'phase7-test-source', citation: 'Synthetic source for the Phase 7 database test (not a real publication)', licence: 'test only', importedBy: 'phase7-test' }
      const plan = planImport([{ manobo: 'zzqximported', english: 'synthetic', ref: 'p. 1' }], { lexicon: [], prefixes: [], suffixes: [], pending: [] })
      await applyImport(tx, plan, src)
      const row = await tx.pendingVocabulary.findUnique({ where: { normalized: 'zzqximported' } })
      assert.ok(row)
      const ctx = JSON.parse(row!.contexts)
      assert.ok(ctx.some((c: any) => c.sourceId === src.id && c.sourceType === 'IMPORT' && c.sourceTitle === src.citation && String(c.line).includes('[p. 1]')))
      assert.ok(row!.reviewNotes?.includes(src.citation) && row!.reviewNotes.includes(src.licence), 'citation and licence in the review notes')
      assert.strictEqual(row!.status, 'PENDING')
      assert.strictEqual(await tx.lexiconEntry.count({ where: { manobo: 'zzqximported' } }), 0)
      return `context keeps sourceId, citation and page ref; review notes keep citation + licence; status PENDING, not in the lexicon`
    })

    // DB9 evaluation runs and their results
    await check('DB9', 'Evaluation run is saved with its results and read back through the relation', async () => {
      const run = await tx.evaluationRun.create({
        data: {
          task: 'GENRE', protocol: 'LOOCV', trainSize: 1, testSize: 1, config: '{"test":"phase7"}', notes: TAG,
          results: { create: [{ system: 'TEST', accuracy: 0.5, macroPrecision: 0.5, macroRecall: 0.5, macroF1: 0.5, labels: '["A","B"]', confusionMatrix: '[[1,0],[1,0]]', perClass: '{}' }] },
        },
      })
      const back = await tx.evaluationRun.findUnique({ where: { id: run.id }, include: { results: true } })
      assert.strictEqual(back!.results.length, 1)
      assert.deepStrictEqual(JSON.parse(back!.results[0].confusionMatrix), [[1, 0], [1, 0]])
      return 'run + 1 result; confusion matrix JSON round-trips'
    })

    // DB10 audit log
    await check('DB10', 'Audit entries are written and retrieved', async () => {
      await recordAudit({ action: 'UPDATE', entityType: 'Phase7Test', entityId: 'phase7', summary: TAG, before: { a: 1 }, after: { a: 2 } }, tx)
      const a = await tx.auditLog.findFirst({ where: { entityType: 'Phase7Test' } })
      assert.ok(a); assert.strictEqual(JSON.parse(a!.after!).a, 2)
      return 'before/after snapshots stored as JSON'
    })

    // DB14 the score card saved with a classification (migration 20261206_revision_phase7, column "scoreCard")
    await check('DB14', 'A classification is saved with its score card (rule, ML and final per genre) and read back unchanged', async () => {
      // Test scores only (two genres); not a prediction
      const sc = buildScoreCard({
        ruleScores: [{ genre: 'RIDDLE', confidence: 0.6 }, { genre: 'PROVERB', confidence: 0.2 }],
        mlScores: [{ genre: 'RIDDLE', probability: 0.3 }, { genre: 'PROVERB', probability: 0.7 }],
        ruleFired: true, text: 'zzqx one two three four', mlSource: 'TRAINED_MODEL',
      })
      const e = await tx.literatureEntry.create({ data: { title: TAG, type: 'ORAL_LITERATURE', content: 'x', source: 'Phase 7 test', communityLocation: 'Test', province: 'Test', municipality: 'Test', genre: 'RIDDLE', themes: '[]', culturalElements: '[]', reviewStatus: 'PENDING' } })
      await tx.classification.create({ data: {
        entryId: e.id, classifiedGenre: sc.decision, classifiedThemes: '[]', confidenceScore: sc.confidence, rulesApplied: '[]',
        probabilities: JSON.stringify(Object.fromEntries(sc.rows.map(r => [r.genre, r.final]))), scoreCard: serializeScoreCard(sc),
      } })
      const back = await tx.classification.findFirst({ where: { entryId: e.id } })
      assert.ok(back?.scoreCard)
      assert.deepStrictEqual(JSON.parse(back!.scoreCard!), JSON.parse(JSON.stringify(sc)))
      assert.strictEqual(back!.confidenceScore, sc.confidence)
      const r0 = sc.rows[0]
      return `decision ${sc.decision}, ${sc.rows.length} rows; ${r0.genre}: rule ${r0.ruleScore}, ML ${r0.mlScore}, final ${r0.final} read back equal`
    })
  })

  // DB11 the unique constraint itself (a separate transaction, since a failed statement aborts a transaction)
  await check('DB11', 'Database rejects a second row with the same normalised form (unique index, P2002)', async () => {
    let code = ''
    await inRollback(async tx => {
      await tx.pendingVocabulary.create({ data: { word: 'zzqxunique', normalized: 'zzqxunique' } })
      try { await tx.pendingVocabulary.create({ data: { word: 'zzqxunique', normalized: 'zzqxunique' } }) } catch (e: any) { code = e.code }
    }).catch(() => {})
    assert.strictEqual(code, 'P2002')
    return 'second create failed with P2002 (unique constraint)'
  })

  // DB12 retrieval of existing records (read only)
  await check('DB12', 'Existing records are retrieved with their relations', async () => {
    const e = await prisma.literatureEntry.findFirst({ where: { reviewStatus: 'VERIFIED' }, include: { reviews: true }, orderBy: { title: 'asc' } })
    const run = await prisma.evaluationRun.findFirst({ include: { results: true, datasetVersion: true }, orderBy: { createdAt: 'desc' } })
    assert.ok(e && run && run.results.length > 0)
    return `entry "${e!.title}" with ${e!.reviews.length} review(s); latest evaluation run ${run!.protocol} with ${run!.results.length} results and dataset version ${run!.datasetVersion ? run!.datasetVersion.size + ' entries' : 'none'}`
  })

  const after = await counts()
  console.log('Row counts after: ', JSON.stringify(after))
  await check('DB13', 'Nothing was left in the database (all counts unchanged)', async () => {
    assert.deepStrictEqual(after, before)
    return 'all 8 table counts equal before and after'
  })

  const failed = results.filter(r => !r.ok).length
  console.log(`\n${results.length - failed} passed, ${failed} failed`)
  if (failed) process.exitCode = 1
}

main().catch(e => { console.error(e); process.exitCode = 1 }).finally(() => prisma.$disconnect())
