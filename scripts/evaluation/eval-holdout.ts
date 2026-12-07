// Independent hold-out test of the genre decision (protocol HOLDOUT_TEST).
//
// Train on ALL human-verified archive entries; test ONLY on labelled pieces supplied in a JSON file
// that were kept out of every development step (rule writing, model training, weight selection).
// This is the evaluation the panel asked for; it cannot be run until such pieces exist (open question Q3).
//
// Input file:
//   {
//     "description": "who collected/labelled the pieces, when, and how they were kept out of development",
//     "synthetic": false,                // true for pipeline tests — such a file is never saved
//     "items": [ { "id": "H001", "title": "…", "transcription": "…", "translation": "…", "label": "PROVERB", "source": "…" } ]
//   }
//
// Leakage checks before scoring (items failing them are excluded and listed):
//   - label must be one of the genres the system was trained on
//   - text must not equal (after normalisation) or nearly duplicate (character 5-gram Jaccard ≥ 0.8) a training entry
//
// Systems reported: MAJORITY, RULES (production and strict profile), ML_ONLY, HYBRID_DEPLOYED (the
// decision exactly as /api/classify makes it: buildScoreCard with DECISION_CONFIG), HYBRID_SELECTED
// (w, τ chosen by nested-CV selection on the training entries only — never on the hold-out items).
// Note: ML here is the in-repo trainer refit on all verified entries (same pipeline as the Colab export),
// not the model file currently active in production.
//
// Run: npm run eval:holdout -- --file path/to/holdout.json [--dry-run]
//      --dry-run prints the report without writing anything to the database.
import 'dotenv/config'
import fs from 'fs'
import path from 'path'
import crypto from 'crypto'
import { prisma } from '../../lib/database/prisma'
import { computeContentHash } from '../../lib/classification/contentHash'
import { loadRuleSet } from '../../lib/classification/ruleStore'
import { classifyHybrid } from '../../lib/classification/hybrid'
import { RulesProfile } from '../../lib/classification/rules'
import { extractEntryText } from '../../lib/classification/evaluation'
import { DEFAULT_TRAINER_CONFIG, fitAndPredictProba, TrainingRow } from '../../lib/classification/genreTrainer'
import { buildScoreCard, DECISION_CONFIG } from '../../lib/classification/decision'
import { finalSelection, EvalRecord, MlCache, DEFAULT_SELECTION, blend, decide } from '../../lib/evaluation/nestedCv'
import { computeMetrics, MetricSet } from '../../lib/evaluation/metrics'
import { saveEvaluationRun } from '../../lib/evaluation/store'

const ABSTAIN = 'UNCLASSIFIED'
const args = process.argv.slice(2)
const fileArg = args[args.indexOf('--file') + 1]
const DRY = args.includes('--dry-run')
const pct = (x: number) => `${(x * 100).toFixed(1)}%`
const f3 = (x: number) => x.toFixed(3)

interface HoldoutItem { id: string; title?: string; transcription?: string; translation?: string; label: string; source?: string }

const norm = (s: string) => s.toLowerCase().normalize('NFKC').replace(/[^\p{L}\p{N}]+/gu, ' ').trim()
const grams = (s: string, n = 5) => { const t = norm(s); const g = new Set<string>(); for (let i = 0; i + n <= t.length; i++) g.add(t.slice(i, i + n)); return g }
const jaccard = (a: Set<string>, b: Set<string>) => { if (!a.size || !b.size) return 0; let inter = 0; a.forEach(x => { if (b.has(x)) inter++ }); return inter / (a.size + b.size - inter) }

async function main() {
  if (!fileArg || fileArg.startsWith('--')) {
    console.error('Usage: npm run eval:holdout -- --file path/to/holdout.json [--dry-run]')
    process.exit(2)
  }
  const raw = fs.readFileSync(path.resolve(fileArg), 'utf8')
  const fileHash = crypto.createHash('sha256').update(raw).digest('hex')
  const input = JSON.parse(raw) as { description?: string; synthetic?: boolean; items: HoldoutItem[] }
  if (!Array.isArray(input.items) || !input.items.length) throw new Error('The file has no items')
  const synthetic = input.synthetic === true
  const save = !DRY && !synthetic
  console.log(`Hold-out file ${path.basename(fileArg)} (sha256 ${fileHash.slice(0, 16)}…), ${input.items.length} items${synthetic ? ' — SYNTHETIC (pipeline test; never saved)' : ''}${DRY ? ' — dry run' : ''}`)

  // Training data: the same verified, unchanged-since-verification entries as eval-nested
  const entries = await prisma.literatureEntry.findMany({ where: { reviewStatus: 'VERIFIED' }, orderBy: { id: 'asc' } })
  const train = entries.filter(e => e.verifiedContentHash && e.verifiedContentHash === computeContentHash(e)).map(e => ({
    id: e.id, title: e.title, label: e.verifiedGenre || e.genre, transcription: e.transcription, translation: e.translation,
    text: extractEntryText(e as any, 'both', true),
  }))
  const classes = Array.from(new Set(train.map(t => t.label))).sort()
  console.log(`Training entries: ${train.length}; classes ${classes.join(', ')}`)
  const { ruleSet } = await loadRuleSet()
  const genreRuleIds = new Set(ruleSet.genre.map(r => r.id))
  const scoreRules = (text: string, profile: RulesProfile) => {
    const r = classifyHybrid(text, 'ALL', 'RULE_BASED', { rules: ruleSet, rulesProfile: profile, genres: classes })
    return {
      all: r.genre.allScores,
      scores: Object.fromEntries(r.genre.allScores.map(s => [s.genre, s.confidence])) as Record<string, number>,
      fired: Object.entries(r.ruleDetails).some(([id, d]) => genreRuleIds.has(id) && d.confidence > 0),
    }
  }

  // Leakage and label checks
  const trainNorm = new Map(train.map(t => [norm(t.text), t]))
  const trainGrams = train.map(t => ({ t, g: grams(t.text) }))
  const excluded: { id: string; reason: string }[] = []
  const seen = new Set<string>()
  const items = input.items.filter(it => {
    const text = extractEntryText({ transcription: it.transcription, translation: it.translation } as any, 'both', true)
    if (!it.id || seen.has(it.id)) { excluded.push({ id: it.id || '(no id)', reason: 'missing or repeated id' }); return false }
    seen.add(it.id)
    if (!classes.includes(it.label)) { excluded.push({ id: it.id, reason: `label "${it.label}" is not a trained genre (${classes.join(', ')})` }); return false }
    if (!norm(text)) { excluded.push({ id: it.id, reason: 'no text' }); return false }
    const same = trainNorm.get(norm(text))
    if (same) { excluded.push({ id: it.id, reason: `same text as training entry "${same.title}"` }); return false }
    const g = grams(text)
    const near = trainGrams.map(x => ({ t: x.t, j: jaccard(g, x.g) })).sort((a, b) => b.j - a.j)[0]
    if (near && near.j >= 0.8) { excluded.push({ id: it.id, reason: `near-duplicate of training entry "${near.t.title}" (5-gram Jaccard ${near.j.toFixed(2)})` }); return false }
    return true
  })
  console.log(`Usable hold-out items: ${items.length}; excluded: ${excluded.length}`)
  excluded.forEach(x => console.log(`  excluded ${x.id}: ${x.reason}`))
  if (!items.length) { console.log('Nothing to evaluate.'); return }

  // ML: fit once on all training entries, predict the hold-out items
  const toRow = (x: { id: string; title?: string; transcription?: string | null; translation?: string | null; label: string }): TrainingRow => ({ id: x.id, title: x.title, transcription: x.transcription ?? null, translation: x.translation ?? null, genre: x.label })
  const t0 = Date.now()
  const mlProba = fitAndPredictProba(train.map(toRow), items.map(toRow), classes, DEFAULT_TRAINER_CONFIG)

  // (w, τ) for HYBRID_SELECTED: selection on the training entries only (production rule profile)
  const devRecords: EvalRecord[] = train.map(t => {
    const s = scoreRules(t.text, 'framework-only')
    return { id: t.id, title: t.title, label: t.label, transcription: t.transcription, translation: t.translation, ruleScores: s.scores, ruleFired: s.fired }
  })
  const cache: MlCache = new Map()
  const sel = finalSelection(devRecords, DEFAULT_TRAINER_CONFIG, DEFAULT_SELECTION, cache)
  console.log(`Selected on training entries only: w = ${sel.weight}, τ = ${sel.threshold}. Deployed config: w = ${DECISION_CONFIG.ruleWeight}, τ = ${DECISION_CONFIG.threshold} (${DECISION_CONFIG.source}).`)

  const counts = new Map<string, number>()
  train.forEach(t => counts.set(t.label, (counts.get(t.label) || 0) + 1))
  const majority = Array.from(counts).sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))[0][0]

  const pred: Record<string, string[]> = { MAJORITY: [], RULES_FRAMEWORK_ONLY: [], RULES_FRAMEWORK_STRICT: [], ML_ONLY: [], HYBRID_DEPLOYED: [], HYBRID_SELECTED: [] }
  const score: Record<string, (number | null)[]> = { MAJORITY: [], RULES_FRAMEWORK_ONLY: [], RULES_FRAMEWORK_STRICT: [], ML_ONLY: [], HYBRID_DEPLOYED: [], HYBRID_SELECTED: [] }
  const rows: string[] = []
  items.forEach((it, i) => {
    const text = extractEntryText({ transcription: it.transcription, translation: it.translation } as any, 'both', true)
    const prod = scoreRules(text, 'framework-only')
    const strict = scoreRules(text, 'framework-strict')
    const ml = mlProba[i]
    const argmax = (v: number[]) => v.indexOf(Math.max(...v))
    const ruleVec = classes.map(c => prod.scores[c] ?? 0)
    const strictVec = classes.map(c => strict.scores[c] ?? 0)

    pred.MAJORITY.push(majority); score.MAJORITY.push(null)
    pred.RULES_FRAMEWORK_ONLY.push(prod.fired ? classes[argmax(ruleVec)] : ABSTAIN); score.RULES_FRAMEWORK_ONLY.push(Math.max(...ruleVec))
    pred.RULES_FRAMEWORK_STRICT.push(strict.fired ? classes[argmax(strictVec)] : ABSTAIN); score.RULES_FRAMEWORK_STRICT.push(Math.max(...strictVec))
    pred.ML_ONLY.push(classes[argmax(ml)]); score.ML_ONLY.push(Math.max(...ml))

    const card = buildScoreCard({
      ruleScores: prod.all,
      mlScores: classes.map((c, k) => ({ genre: c, probability: ml[k] })),
      ruleFired: prod.fired,
      text: [it.transcription, it.translation].filter(Boolean).join(' '),
      mlSource: 'TRAINED_MODEL',
      config: DECISION_CONFIG,
    })
    pred.HYBRID_DEPLOYED.push(card.decision); score.HYBRID_DEPLOYED.push(card.top?.final ?? null)

    const d = decide(blend(ruleVec, ml, sel.weight, prod.fired), classes, sel.threshold)
    pred.HYBRID_SELECTED.push(d.label); score.HYBRID_SELECTED.push(d.top)
    rows.push(`  ${it.id.padEnd(10)} ${it.label.padEnd(9)} rules ${pred.RULES_FRAMEWORK_ONLY[i].padEnd(12)} ML ${pred.ML_ONLY[i].padEnd(9)} deployed ${card.decision.padEnd(12)} selected ${d.label}`)
  })

  const yTrue = items.map(it => it.label)
  const line = (name: string, m: MetricSet) =>
    `  ${name.padEnd(24)} acc ${pct(m.accuracy).padStart(6)}  macroF1 ${f3(m.macroF1)}  coverage ${pct(m.coverage).padStart(6)}  acc-on-answered ${m.accuracyOnAnswered === null ? '—' : pct(m.accuracyOnAnswered)}`
  console.log(`\n# Hold-out test — ${items.length} items, trained on ${train.length} verified entries`)
  console.log(`# Test label counts: ${JSON.stringify(Object.fromEntries(classes.map(c => [c, yTrue.filter(y => y === c).length])))}`)
  if (items.length < 30) console.log(`# Small test set: one item changes accuracy by ${pct(1 / items.length)}. Report counts, not only percentages.`)
  for (const s of Object.keys(pred)) console.log(line(s, computeMetrics(yTrue, pred[s], classes)))
  console.log('\n  per item:')
  rows.forEach(r => console.log(r))

  if (!save) {
    console.log(`\nNot saved (${synthetic ? 'synthetic file' : 'dry run'}).`)
    return
  }
  const run = await saveEvaluationRun({
    task: 'GENRE',
    protocol: 'HOLDOUT_TEST',
    datasetDescription: input.description || `Hold-out file ${path.basename(fileArg)}`,
    records: items.map(it => ({ id: it.id, title: it.title, label: it.label, group: it.source, contentHash: crypto.createHash('sha256').update(norm(`${it.transcription || ''} ${it.translation || ''}`)).digest('hex') })),
    modelVersion: `char_wb 3-5 TF-IDF${DEFAULT_TRAINER_CONFIG.formFeatures ? ' + form features' : ''} + LogisticRegression (fit on all verified entries)`,
    trainSize: train.length,
    testSize: items.length,
    config: { holdoutFileSha256: fileHash, excluded, deployed: { ruleWeight: DECISION_CONFIG.ruleWeight, threshold: DECISION_CONFIG.threshold, rulesProfile: DECISION_CONFIG.rulesProfile, minWords: DECISION_CONFIG.minWords }, selected: { weight: sel.weight, threshold: sel.threshold }, trainer: { C: DEFAULT_TRAINER_CONFIG.C, ngramRange: DEFAULT_TRAINER_CONFIG.ngramRange } },
    notes: 'Independent hold-out test: items kept out of rule writing, training and weight selection.',
    triggeredBy: 'script:eval-holdout',
    durationMs: Date.now() - t0,
    systems: Object.keys(pred).map(s => ({ system: s, predicted: pred[s], scores: score[s] })),
    labelOrder: classes,
  })
  console.log(`\nSaved EvaluationRun ${run.id} (HOLDOUT_TEST, ${run.results.length} systems)`)
}

main()
  .catch(e => { console.error(e); process.exitCode = 1 })
  .finally(() => prisma.$disconnect())
