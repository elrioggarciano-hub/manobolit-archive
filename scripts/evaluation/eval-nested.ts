// Phase 3 evaluation of the genre decision on the live verified dataset.
//
//   1. Freeze the dataset: human-verified entries whose text has not changed since verification
//      (same rule as the training export), with rule scores for each rule profile.
//   2. Nested leave-one-out CV (lib/evaluation/nestedCv.ts) for the 'framework-strict' and
//      'framework-only' rule profiles: majority, rules only, ML only, hybrid with the old fixed
//      w=0.5/τ=0.35, and hybrid with (w, τ) chosen inside each fold.
//   3. Reproduce the previously reported figures with the old rule-score normalisation
//      (softmax over the fallback-corpus genre list) to show where they came from.
//   4. The deployable (w, τ): the same selection procedure run once on all entries, with a
//      sensitivity check on the abstention cost.
//   5. Save each protocol as an EvaluationRun (unless --no-save).
//
// Run: npm run eval:nested [-- --out <dir>]  (writes EvaluationRun rows; nothing else in the database changes)
//      npm run eval:nested -- --no-save
import 'dotenv/config'
import fs from 'fs'
import path from 'path'
import { prisma } from '../../lib/database/prisma'
import { computeContentHash } from '../../lib/classification/contentHash'
import { loadRuleSet } from '../../lib/classification/ruleStore'
import { classifyHybrid, matchWordBoundary } from '../../lib/classification/hybrid'
import { cleanClassificationText } from '../../lib/classification/textCleaning'
import { buildRuleSet, RuleSet } from '../../lib/classification/rules'
import { extractEntryText } from '../../lib/classification/evaluation'
import { DEFAULT_ACTIVE_GENRES } from '../../lib/classification/trainingCorpus'
import { RulesProfile } from '../../lib/classification/rules'
import { DEFAULT_TRAINER_CONFIG } from '../../lib/classification/genreTrainer'
import { runNestedCv, finalSelection, selectionSensitivity, EvalRecord, MlCache, DEFAULT_SELECTION, NestedCvResult } from '../../lib/evaluation/nestedCv'
import { computeMetrics, MetricSet } from '../../lib/evaluation/metrics'
import { saveEvaluationRun, datasetFingerprint } from '../../lib/evaluation/store'

const SAVE = !process.argv.includes('--no-save')
// --out <dir>: write the evidence files elsewhere, so a later run does not overwrite the Phase 3 evidence
const outArg = process.argv.indexOf('--out')
const OUT_DIR = outArg > 0 ? path.resolve(process.argv[outArg + 1]) : path.join(__dirname, '..', '..', 'docs', 'revision', 'evidence', 'phase3')
const pct = (x: number) => `${(x * 100).toFixed(1)}%`
const f3 = (x: number) => x.toFixed(3)

async function main() {
  fs.mkdirSync(OUT_DIR, { recursive: true })
  const entries = await prisma.literatureEntry.findMany({ where: { reviewStatus: 'VERIFIED' }, orderBy: { id: 'asc' } })
  const verified = entries.filter(e => e.verifiedContentHash && e.verifiedContentHash === computeContentHash(e))
  console.log(`Verified entries: ${entries.length}; text unchanged since verification: ${verified.length}`)
  const { ruleSet } = await loadRuleSet()
  console.log(`Rule base: ${ruleSet.origin}, ${ruleSet.genre.length} genre rules`)

  const labelOf = (e: (typeof verified)[number]) => e.verifiedGenre || e.genre
  const classes = Array.from(new Set(verified.map(labelOf))).sort()
  const genreRuleIds = new Set(ruleSet.genre.map(r => r.id))

  // Rule scores exactly as computed in production: RULE_BASED mode, softmax (T = 0.25) over `genres`
  const scoreRules = (text: string, profile: RulesProfile, genres: readonly string[], rules: RuleSet = ruleSet) => {
    const r = classifyHybrid(text, 'ALL', 'RULE_BASED', { rules, rulesProfile: profile, genres })
    const fired = Object.entries(r.ruleDetails).some(([id, d]) => genreRuleIds.has(id) && d.confidence > 0)
    return { scores: Object.fromEntries(r.genre.allScores.map(s => [s.genre, s.confidence])), fired, matched: Object.fromEntries(Object.entries(r.ruleDetails).filter(([id, d]) => genreRuleIds.has(id) && d.matched.length).map(([id, d]) => [id, d.matched.map(m => m.term)])) }
  }

  const variants: { key: string; profile: RulesProfile; genres: readonly string[]; note: string; termLoo?: boolean }[] = [
    { key: 'framework-strict-termLOO', profile: 'framework-strict', genres: classes, termLoo: true, note: 'strict profile, and in each fold every rule term found only in the held-out entry is removed (most honest)' },
    { key: 'framework-only-termLOO', profile: 'framework-only', genres: classes, termLoo: true, note: 'production profile, and in each fold every rule term found only in the held-out entry is removed' },
    { key: 'framework-strict', profile: 'framework-strict', genres: classes, note: 'corpus-tuned and label terms excluded; softmax over the verified genres (as /api/classify)' },
    { key: 'framework-only', profile: 'framework-only', genres: classes, note: 'production rule profile; softmax over the verified genres (as /api/classify)' },
    { key: 'framework-only-legacy8', profile: 'framework-only', genres: DEFAULT_ACTIVE_GENRES, note: `old training-time normalisation: softmax over the ${DEFAULT_ACTIVE_GENRES.length} fallback-corpus genres (how the reported 90.9% was computed)` },
  ]

  const base = verified.map(e => ({
    id: e.id,
    title: e.title,
    label: labelOf(e),
    source: e.source,
    transcription: e.transcription,
    translation: e.translation,
    contentHash: e.verifiedContentHash!,
    text: extractEntryText(e as any, 'both', true),
  }))
  const recordsBy: Record<string, EvalRecord[]> = {}
  const matchedBy: Record<string, Record<string, Record<string, string[]>>> = {}
  for (const v of variants) {
    matchedBy[v.key] = {}
    recordsBy[v.key] = base.map(b => {
      const s = scoreRules(b.text, v.profile, v.genres)
      matchedBy[v.key][b.id] = s.matched
      return { id: b.id, title: b.title, label: b.label, transcription: b.transcription, translation: b.translation, ruleScores: s.scores, ruleFired: s.fired }
    })
  }

  // Term-held-out rule scores: in outer fold i, a genre-rule term is removed if every verified entry that
  // contains it (after the same cleaning the rules see) is the test entry i or the scored entry j itself.
  // Such a term can only have been written from those entries, so it would not exist for unseen text.
  const normTexts = base.map(b => cleanClassificationText(b.text).toLowerCase())
  const allTerms = Array.from(new Set(ruleSet.genre.flatMap(r => [...r.keywords, ...r.phrases, ...r.contextClues].map(t => t.trim()).filter(Boolean))))
  const occurrence = new Map(allTerms.map(t => [t, normTexts.map((x, k) => (matchWordBoundary(x, t) ? k : -1)).filter(k => k >= 0)]))
  const ruleSetWithout = (removed: string[]) =>
    buildRuleSet([...ruleSet.genre, ...ruleSet.theme, ...ruleSet.location], { ...ruleSet.exclusions, strictCorpusTerms: [...ruleSet.exclusions.strictCorpusTerms, ...removed], corpusTunedTerms: [...ruleSet.exclusions.corpusTunedTerms, ...removed] }, ruleSet.origin)
  const termLooFold = (profile: RulesProfile) => (i: number): EvalRecord[] =>
    base.map((b, j) => {
      const allowed = new Set([i, j])
      const removed = allTerms.filter(t => { const occ = occurrence.get(t)!; return occ.length > 0 && occ.every(k => allowed.has(k)) })
      const s = scoreRules(b.text, profile, classes, ruleSetWithout(removed))
      return { id: b.id, title: b.title, label: b.label, transcription: b.transcription, translation: b.translation, ruleScores: s.scores, ruleFired: s.fired }
    })
  const uniqueTermCount = allTerms.filter(t => occurrence.get(t)!.length === 1).length
  console.log(`Genre-rule terms: ${allTerms.length}; occurring in exactly one verified entry: ${uniqueTermCount}`)

  // Frozen snapshot (ids, labels, hashes, rule scores) so the run can be re-checked later
  const dsRecords = base.map(b => ({ id: b.id, title: b.title, label: b.label, contentHash: b.contentHash, group: b.source }))
  const fingerprint = datasetFingerprint('GENRE', dsRecords)
  fs.writeFileSync(
    path.join(OUT_DIR, 'eval-dataset-snapshot.json'),
    JSON.stringify({ createdAt: new Date().toISOString(), fingerprint, classes, ruleBase: ruleSet.origin, records: base.map(b => ({ id: b.id, title: b.title, label: b.label, source: b.source, contentHash: b.contentHash, ruleScores: Object.fromEntries(variants.map(v => [v.key, recordsBy[v.key].find(r => r.id === b.id)!.ruleScores])), matchedRuleTerms: Object.fromEntries(variants.map(v => [v.key, matchedBy[v.key][b.id]])) })) }, null, 2)
  )
  console.log(`Dataset fingerprint ${fingerprint.slice(0, 16)}…  classes ${classes.join(', ')}`)
  console.log('Label counts:', JSON.stringify(Object.fromEntries(classes.map(c => [c, base.filter(b => b.label === c).length]))))
  console.log('Sources:', JSON.stringify(base.reduce((m, b) => ({ ...m, [b.source]: (m[b.source] || 0) + 1 }), {} as Record<string, number>)))

  const cache: MlCache = new Map()
  const results: Record<string, NestedCvResult> = {}
  for (const v of variants) {
    const t0 = Date.now()
    results[v.key] = runNestedCv(recordsBy[v.key], { cache, recordsForFold: v.termLoo ? termLooFold(v.profile) : undefined, onProgress: (d, n) => { if (d % 5 === 0 || d === n) process.stdout.write(`  ${v.key}: ${d}/${n} outer folds\r`) } })
    console.log(`  ${v.key}: done in ${((Date.now() - t0) / 1000).toFixed(1)} s (ML fits cached: ${cache.size})      `)
  }

  const row = (name: string, m: MetricSet) =>
    `  ${name.padEnd(34)} acc ${pct(m.accuracy).padStart(6)}  macroP ${f3(m.macroPrecision)}  macroR ${f3(m.macroRecall)}  macroF1 ${f3(m.macroF1)}  coverage ${pct(m.coverage).padStart(6)}  acc-on-answered ${m.accuracyOnAnswered === null ? '  —  ' : pct(m.accuracyOnAnswered)}`

  const report: string[] = []
  const systemsFor = (r: NestedCvResult, key: string) => [
    { system: 'MAJORITY', predicted: r.predictions.map(p => p.majority) },
    { system: `RULES_${key.toUpperCase().replace(/-/g, '_')}`, predicted: r.predictions.map(p => p.rulesOnly) },
    { system: 'ML_ONLY', predicted: r.predictions.map(p => p.mlOnly), scores: r.predictions.map(p => p.mlTop) },
    { system: 'HYBRID_FIXED_W0.5_T0.35', predicted: r.predictions.map(p => p.hybridFixed), scores: r.predictions.map(p => p.hybridFixedTop) },
    { system: 'HYBRID_NESTED', predicted: r.predictions.map(p => p.hybridNested), scores: r.predictions.map(p => p.hybridNestedTop) },
  ]
  for (const v of variants) {
    const r = results[v.key]
    const yTrue = r.predictions.map(p => p.trueLabel)
    report.push(`\n## Rule scores: ${v.key} — ${v.note}`)
    for (const s of systemsFor(r, v.key)) report.push(row(s.system, computeMetrics(yTrue, s.predicted, r.classes)))
    const ws = r.predictions.map(p => p.selection.weight)
    const ts = r.predictions.map(p => p.selection.threshold)
    const freq = (a: number[]) => Object.entries(a.reduce((m, x) => ({ ...m, [x]: (m[x] || 0) + 1 }), {} as Record<string, number>)).map(([k, c]) => `${k}×${c}`).join(' ')
    report.push(`  (w, τ) chosen inside the 22 outer folds — w: ${freq(ws)} | τ: ${freq(ts)}`)
    const wrong = r.predictions.filter(p => p.hybridNested !== p.trueLabel)
    report.push(`  HYBRID_NESTED errors/abstentions: ${wrong.map(p => `${p.title} [${p.trueLabel}→${p.hybridNested}]`).join('; ') || 'none'}`)
  }

  // Hybrid without abstention (argmax of the blend at w = 0.5) — the number comparable to a plain accuracy
  report.push('\n## Hybrid at w = 0.5 without abstention (argmax), same outer folds')
  for (const v of variants) {
    const r = results[v.key]
    const pred = r.predictions.map(p => {
      const b = r.classes.map((_, k) => 0.5 * p.ruleVector[k] + 0.5 * p.mlVector[k])
      return r.classes[b.indexOf(Math.max(...b))]
    })
    report.push(row(`${v.key}`, computeMetrics(r.predictions.map(p => p.trueLabel), pred, r.classes)))
  }

  // Deployable selection on all entries + sensitivity to the abstention cost
  report.push('\n## Deployable (w, τ): selection procedure run once on all entries (LOO ML probabilities)')
  for (const key of ['framework-strict', 'framework-only']) {
    const fsel = finalSelection(recordsBy[key], DEFAULT_TRAINER_CONFIG, DEFAULT_SELECTION, cache)
    report.push(`  ${key}: w = ${fsel.weight}, τ = ${fsel.threshold}  (inner macro-F1 ${f3(fsel.innerMacroF1)}, risk ${fsel.innerRisk}, coverage ${pct(fsel.innerCoverage)})`)
    const sens = selectionSensitivity(recordsBy[key], [0.3, 0.5, 0.7], DEFAULT_TRAINER_CONFIG, DEFAULT_SELECTION, cache)
    report.push(`    sensitivity to abstention cost c: ${sens.map(s => `c=${s.abstainCost} → τ=${s.threshold} (coverage ${pct(s.innerCoverage)})`).join(' | ')}`)
    // Risk–coverage table at the selected w (LOO ML probabilities on all entries)
    const recs = recordsBy[key]
    const blended = recs.map((r, i) => fsel.classes.map((c, k) => fsel.weight * (r.ruleScores[c] ?? 0) + (1 - fsel.weight) * fsel.mlLoo[i][k]))
    report.push(`    risk–coverage at w = ${fsel.weight}:  τ  | answered | correct of answered | errors | risk (c=0.5)`)
    for (const t of DEFAULT_SELECTION.thresholds) {
      let ans = 0, ok = 0
      blended.forEach((b, i) => {
        const top = Math.max(...b)
        if (top >= t) { ans++; if (fsel.classes[b.indexOf(top)] === recs[i].label) ok++ }
      })
      const risk = (ans - ok + 0.5 * (recs.length - ans)) / recs.length
      report.push(`      ${t.toFixed(2)} | ${String(ans).padStart(2)}/${recs.length} | ${ans ? pct(ok / ans) : '  —  '} | ${ans - ok} | ${risk.toFixed(3)}`)
    }
  }
  report.push('\n## Grouped (leave-one-source-out) CV: not possible')
  const bySource: Record<string, Record<string, number>> = {}
  base.forEach(b => { bySource[b.source] = bySource[b.source] || {}; bySource[b.source][b.label] = (bySource[b.source][b.label] || 0) + 1 })
  report.push(`  source × genre: ${JSON.stringify(bySource)}`)
  report.push('  Every SONG comes from one source and every other genre from the other, so holding out a source removes')
  report.push('  whole classes. Genre and source are confounded: SONG predictions may rely on source-specific style.')

  const header = [
    `# Nested leave-one-out evaluation of the genre decision — ${new Date().toISOString()}`,
    `# N = ${base.length} verified entries (fingerprint ${fingerprint}); classes ${classes.join(', ')}`,
    `# Selection: w ∈ {${DEFAULT_SELECTION.weights.join(', ')}} by inner macro-F1; τ ∈ {${DEFAULT_SELECTION.thresholds.join(', ')}} by min risk with abstention cost c = ${DEFAULT_SELECTION.abstainCost}`,
    `# UNCLASSIFIED (abstention) counts as an error in accuracy / macro metrics.`,
    `# NOTE: these 22 entries are the only labelled data; rule terms were partly written while reading them.`,
    `#       No result here is an independent test. 'framework-strict' is the least optimistic rule profile.`,
  ]
  const text = [...header, ...report].join('\n')
  console.log(text)
  fs.writeFileSync(path.join(OUT_DIR, 'nested-cv-results.txt'), text + '\n')
  fs.writeFileSync(path.join(OUT_DIR, 'nested-cv-predictions.json'), JSON.stringify(Object.fromEntries(variants.map(v => [v.key, results[v.key].predictions])), null, 2))

  if (SAVE) {
    for (const v of variants) {
      const r = results[v.key]
      const run = await saveEvaluationRun({
        task: 'GENRE',
        protocol: 'NESTED_CV',
        datasetDescription: `${base.length} human-verified archive entries (text unchanged since verification)`,
        records: dsRecords,
        modelVersion: `char_wb 3-5 TF-IDF${DEFAULT_TRAINER_CONFIG.formFeatures ? ' + form features' : ''} + LogisticRegression (refit per fold)`,
        trainSize: base.length - 1,
        testSize: 1,
        config: { rulesProfile: v.key, note: v.note, selection: DEFAULT_SELECTION, fixed: r.fixed, trainer: { C: DEFAULT_TRAINER_CONFIG.C, ngramRange: DEFAULT_TRAINER_CONFIG.ngramRange } },
        notes: 'Nested leave-one-out on the only labelled data. Development estimate; NOT an independent test (rule terms were partly written from these entries).',
        triggeredBy: 'script:eval-nested',
        durationMs: r.durationMs,
        systems: systemsFor(r, v.key),
        labelOrder: r.classes,
      })
      console.log(`Saved EvaluationRun ${run.id} (${v.key}, ${run.results.length} systems)`)
    }
  }
}

main()
  .catch(e => { console.error(e); process.exitCode = 1 })
  .finally(() => prisma.$disconnect())
