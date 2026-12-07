// Unit tests for the vocabulary import pipeline (lib/lexicon/importer.ts). No database: synthetic forms
// prefixed with "x" and an in-memory stand-in for the pending table.
// Run: npm run test:import
import assert from 'assert'
import { parseCsv, toImportRow, validateSource, planImport, importContexts, applyImport, summarisePlan, PlanContext, ImportSource } from '../../lib/lexicon/importer'

let passed = 0
const ok = async (name: string, fn: () => void | Promise<void>) => { await fn(); passed++; console.log(`  PASS ${name}`) }

const SRC: ImportSource = { id: 'test-list-2026', citation: 'Synthetic test list (unit test, not research data)', licence: 'test only', importedBy: 'unit test' }
const ctx = (): PlanContext => ({
  lexicon: [
    { id: 'L1', manobo: 'xbalay', english: 'house', bisaya: 'balay' },
    { id: 'L2', manobo: 'xwuhig', root: null, english: 'water; river', bisaya: 'tubig' },
  ],
  prefixes: ['mag'],
  suffixes: ['xan'],
  pending: [
    { id: 'P1', normalized: 'xkalasan', status: 'PENDING' },
    { id: 'P2', normalized: 'xdaan', status: 'REJECTED' },
  ],
})

async function main() {
  console.log('Parsing')
  await ok('C1 CSV: BOM, quoted commas, doubled quotes, CRLF, blank lines', () => {
    const rows = parseCsv('﻿manobo,english,example\r\nxbato,"stone, rock","say ""xbato"" here"\r\n\r\nxkayu,wood,\n')
    assert.deepStrictEqual(rows, [{ manobo: 'xbato', english: 'stone, rock', example: 'say "xbato" here' }, { manobo: 'xkayu', english: 'wood', example: '' }])
  })
  await ok('C2 column aliases (Word / Cebuano / POS / Page)', () => {
    assert.deepStrictEqual(toImportRow({ Word: 'xbato', Cebuano: 'bato', POS: 'n', Page: '12', Empty: '' }), { manobo: 'xbato', bisaya: 'bato', partOfSpeech: 'n', ref: '12' })
  })
  await ok('C3 source must have id, citation, licence and importer', () => {
    assert.strictEqual(validateSource(SRC).length, 0)
    assert.strictEqual(validateSource({ id: 'Bad Id', citation: 'short', licence: '', importedBy: '' }).length, 4)
  })

  console.log('Plan')
  const plan = planImport([
    { manobo: 'xbato', english: 'stone' }, // 1 new
    { manobo: 'xBalay', english: 'house' }, // 2 in lexicon, same gloss
    { manobo: 'xwuhig', english: 'rain' }, // 3 in lexicon, different gloss
    { manobo: 'xkalasan', english: 'forest' }, // 4 already pending
    { manobo: 'xdaan', english: 'old' }, // 5 rejected before
    { manobo: 'xbato', english: 'hard thing' }, // 6 second sense of row 1
    { manobo: 'xdako kaayo', english: 'very big' }, // 7 multi-word
    { manobo: 'xsuba' }, // 8 no meaning
    { manobo: 'x2', english: 'two' }, // 9 digit
    { manobo: 'xbuhig', english: 'water?' }, // 10 new, o/u-type variant? (no: b≠w) → similar spelling hint
    { manobo: 'magxbalay', english: 'build a house' }, // 11 new, prefix + lexicon word
    { manobo: 'xwohig', english: 'water' }, // 12 new, spelling variant of xwuhig (o/u)
  ], ctx())
  const by = (row: number) => plan.find(p => p.row === row)!
  await ok('P1 actions per row', () => {
    assert.deepStrictEqual(plan.map(p => p.action), ['NEW_PENDING', 'ALREADY_IN_LEXICON', 'ALREADY_IN_LEXICON', 'ADD_TO_PENDING', 'ALREADY_DECIDED', 'ADDITIONAL_SENSE', 'INVALID', 'INVALID', 'INVALID', 'NEW_PENDING', 'NEW_PENDING', 'NEW_PENDING'])
    assert.deepStrictEqual(summarisePlan(plan), { NEW_PENDING: 4, ADD_TO_PENDING: 1, ADDITIONAL_SENSE: 1, ALREADY_IN_LEXICON: 2, ALREADY_DECIDED: 1, INVALID: 3 })
  })
  await ok('P2 lexicon comparison: same gloss vs differing gloss (one of several glosses counts as same)', () => {
    assert.strictEqual(by(2).glossDiffers, false)
    assert.strictEqual(by(3).glossDiffers, true)
    assert.strictEqual(planImport([{ manobo: 'xwuhig', english: 'River' }], ctx())[0].glossDiffers, false)
    // a spelling-variant row without a gloss: described, and not reported as a differing gloss
    const v = planImport([{ manobo: 'xwohig', english: 'water' }], { ...ctx(), lexicon: [...ctx().lexicon, { id: 'L3', manobo: 'xwohig', root: 'xwuhig' }] })[0]
    assert.deepStrictEqual([v.action, v.glossDiffers, v.lexiconGlosses], ['ALREADY_IN_LEXICON', false, ['spelling variant of xwuhig (no gloss)']])
  })
  await ok('P3 a repeated word becomes a second sense of the first row', () => {
    assert.deepStrictEqual(by(1).senses.map(s => s.english), ['stone', 'hard thing'])
  })
  await ok('P4 duplicate hints: o/u spelling variant, prefix + listed word; never merged', () => {
    assert.ok(by(12).hints.some(h => h.form === 'xwuhig' && h.reason === 'SPELLING_VARIANT' && h.lexiconId === 'L2'))
    assert.ok(by(11).hints.some(h => h.form === 'xbalay' && h.reason === 'AFFIXED_FORM'))
    assert.strictEqual(by(12).action, 'NEW_PENDING')
  })
  await ok('P5 evidence lines carry the citation; a listing counts 0 occurrences', () => {
    const c = importContexts(by(1), SRC)
    assert.strictEqual(c.length, 2)
    assert.ok(c.every(x => x.sourceType === 'IMPORT' && x.sourceId === SRC.id && x.sourceTitle === SRC.citation && x.count === 0))
    assert.ok(c[0].line.startsWith('xbato: stone'))
  })

  console.log('Apply (in-memory table)')
  const table = new Map<string, any>([['P1', { id: 'P1', word: 'xkalasan', normalized: 'xkalasan', status: 'PENDING', occurrences: 3, contexts: JSON.stringify([{ sourceType: 'ENTRY', sourceId: 'E1', sourceTitle: 'Entry 1', line: 'xkalasan line', count: 3 }]), proposedEnglish: 'woods', proposedBisaya: null, proposedDefinition: null, proposedPos: null, proposedDialect: null, reviewNotes: null }]])
  const db = {
    pendingVocabulary: {
      createMany: async ({ data }: any) => { let count = 0; for (const d of data) { if ([...table.values()].some(r => r.normalized === d.normalized)) continue; table.set('N' + table.size, { id: 'N' + table.size, status: 'PENDING', ...d }); count++ } return { count } },
      findUnique: async ({ where }: any) => table.get(where.id) || null,
      update: async ({ where, data }: any) => { const r = { ...table.get(where.id), ...data }; table.set(where.id, r); return r },
    },
  }
  const now = new Date('2026-12-04T00:00:00Z')
  await ok('A1 new rows are PENDING with the source glosses as proposals and a provenance note', async () => {
    const r = await applyImport(db, plan, SRC, { now })
    assert.deepStrictEqual(r, { created: 4, updated: 1 })
    const bato = [...table.values()].find(x => x.normalized === 'xbato')
    assert.strictEqual(bato.status, 'PENDING')
    assert.strictEqual(bato.proposedEnglish, 'stone')
    assert.strictEqual(bato.occurrences, 0)
    assert.ok(bato.reviewNotes.includes(SRC.citation) && bato.reviewNotes.includes('Licence/permission: test only') && bato.reviewNotes.includes('2026-12-04'))
  })
  await ok('A2 an existing pending word keeps its proposals and its text evidence; the source is added', () => {
    const p1 = table.get('P1')
    assert.strictEqual(p1.proposedEnglish, 'woods')
    const ctxs = JSON.parse(p1.contexts)
    assert.deepStrictEqual(ctxs.map((c: any) => c.sourceType), ['ENTRY', 'IMPORT'])
    assert.strictEqual(p1.occurrences, 3)
  })
  await ok('A3 re-importing the same source does not duplicate rows, evidence or notes', async () => {
    const plan2 = planImport([{ manobo: 'xkalasan', english: 'forest' }], { ...ctx() })
    await applyImport(db, plan2, SRC, { now })
    await applyImport(db, plan2, SRC, { now })
    const p1 = table.get('P1')
    assert.strictEqual(JSON.parse(p1.contexts).filter((c: any) => c.sourceType === 'IMPORT').length, 1)
    assert.strictEqual(p1.reviewNotes.split(SRC.citation).length - 1, 1)
    assert.strictEqual([...table.values()].length, 5)
  })

  console.log(`\n${passed} tests passed`)
}
main().catch(e => { console.error('FAIL', e); process.exitCode = 1 })
