// Nested cross-validation for the rule-based + ML genre decision (pure functions, no database).
//
// Why nested: the rule weight w and the abstention threshold τ are chosen from data. If they are chosen
// on the same entries that are then used to report accuracy, the reported accuracy is optimistic.
// Here every outer test entry is predicted with a (w, τ) chosen ONLY from the other entries:
//
//   outer loop  — leave one entry out (the test entry)
//     inner loop — leave-one-out over the remaining n−1 entries: the ML model is refit on n−2 entries
//                  for each inner entry, giving out-of-fold ML probabilities for the n−1 entries
//     selection — choose w (max macro-F1, no abstention) and then τ (min risk, see below) on those
//                 n−1 out-of-fold predictions
//     test       — refit the ML model on the n−1 entries, predict the test entry, apply (w, τ)
//
// Selection rules (fixed before looking at results):
//   w: maximise inner macro-F1 of argmax(w·rule + (1−w)·ML); ties → the w closest to 0.5, then smaller w.
//   τ: minimise the selective-classification risk (Chow 1970):
//        risk(τ) = (wrong answers + c · abstentions) / n,   c = cost of an abstention relative to an error
//      with c = 0.5 by default (sending an entry to a human reviewer costs half as much as a wrong label);
//      ties → the smaller τ (more entries answered).
//
// The rule base itself has no fitted parameters, but some rule terms were written while looking at the
// archive entries. Nested CV cannot remove that; it is handled by evaluating the 'framework-strict'
// rule profile, which excludes the corpus-tuned terms (see lib/classification/rules.ts).

import { fitAndPredictProba, TrainingRow, TrainerConfig, DEFAULT_TRAINER_CONFIG } from '../classification/genreTrainer'
import { computeMetrics, ABSTAIN } from './metrics'

export interface EvalRecord {
  id: string
  title: string
  label: string
  transcription: string | null
  translation: string | null
  /** rule score per class (softmax-normalised, as in production) for one rule profile */
  ruleScores: Record<string, number>
  /** whether any genre rule matched at all (rules-only abstains when none did) */
  ruleFired: boolean
}

export interface SelectionConfig {
  weights: number[]
  thresholds: number[]
  abstainCost: number
}

const range = (from: number, to: number, step: number) => {
  const out: number[] = []
  for (let v = from; v <= to + 1e-9; v += step) out.push(Math.round(v * 1000) / 1000)
  return out
}

export const DEFAULT_SELECTION: SelectionConfig = {
  weights: range(0, 1, 0.1),
  thresholds: range(0, 0.7, 0.05),
  abstainCost: 0.5,
}

const argmax = (a: number[]) => a.reduce((b, v, i) => (v > a[b] ? i : b), 0)
const round4 = (x: number) => Math.round(x * 10000) / 10000

/** Same rule as buildScoreCard: when no genre rule matched (ruleFired false), the rule weight is 0. */
export function blend(rule: number[], ml: number[], w: number, ruleFired = true): number[] {
  const ww = ruleFired ? w : 0
  return rule.map((r, k) => ww * r + (1 - ww) * ml[k])
}

export function decide(scores: number[], classes: string[], tau: number): { label: string; top: number } {
  const i = argmax(scores)
  const top = scores[i]
  return { label: top >= tau ? classes[i] : ABSTAIN, top }
}

export interface Selection {
  weight: number
  threshold: number
  innerMacroF1: number
  innerAccuracy: number
  innerRisk: number
  innerCoverage: number
}

/** Chooses (w, τ) from out-of-fold predictions of the training entries only. */
export function selectWeightAndThreshold(
  yTrue: string[],
  ruleMat: number[][],
  mlMat: number[][],
  classes: string[],
  sel: SelectionConfig = DEFAULT_SELECTION,
  /** per entry: did a genre rule match? (missing = yes) */
  fired?: boolean[]
): Selection {
  let best: { w: number; f1: number; acc: number } | null = null
  for (const w of sel.weights) {
    const pred = ruleMat.map((r, i) => classes[argmax(blend(r, mlMat[i], w, fired?.[i] ?? true))])
    const m = computeMetrics(yTrue, pred, classes)
    const better =
      !best ||
      m.macroF1 > best.f1 + 1e-12 ||
      (Math.abs(m.macroF1 - best.f1) <= 1e-12 &&
        (Math.abs(w - 0.5) < Math.abs(best.w - 0.5) - 1e-12 || (Math.abs(Math.abs(w - 0.5) - Math.abs(best.w - 0.5)) <= 1e-12 && w < best.w)))
    if (better) best = { w, f1: m.macroF1, acc: m.accuracy }
  }
  const w = best!.w
  const scores = ruleMat.map((r, i) => blend(r, mlMat[i], w, fired?.[i] ?? true))
  let bestT: { t: number; risk: number; cov: number } | null = null
  for (const t of sel.thresholds) {
    let wrong = 0, abstain = 0
    scores.forEach((s, i) => {
      const d = decide(s, classes, t)
      if (d.label === ABSTAIN) abstain++
      else if (d.label !== yTrue[i]) wrong++
    })
    const risk = (wrong + sel.abstainCost * abstain) / yTrue.length
    if (!bestT || risk < bestT.risk - 1e-12) bestT = { t, risk, cov: 1 - abstain / yTrue.length }
  }
  return { weight: w, threshold: bestT!.t, innerMacroF1: best!.f1, innerAccuracy: best!.acc, innerRisk: round4(bestT!.risk), innerCoverage: round4(bestT!.cov) }
}

const toRow = (r: EvalRecord): TrainingRow => ({ id: r.id, title: r.title, transcription: r.transcription, translation: r.translation, genre: r.label })

/** Cache of fitted-model predictions, keyed by (training rows, test row). ML does not depend on the rule profile. */
export type MlCache = Map<string, number[]>

function mlProba(records: EvalRecord[], trainIdx: number[], testIdx: number, classes: string[], cfg: TrainerConfig, cache?: MlCache): number[] {
  const key = `${trainIdx.join(',')}|${testIdx}`
  const hit = cache?.get(key)
  if (hit) return hit
  const p = fitAndPredictProba(trainIdx.map(j => toRow(records[j])), [toRow(records[testIdx])], classes, cfg)[0]
  cache?.set(key, p)
  return p
}

/** Leave-one-out ML probabilities for the records at `idx` (each refit without the predicted record). */
export function looMlProba(records: EvalRecord[], idx: number[], classes: string[], cfg: TrainerConfig, cache?: MlCache): number[][] {
  return idx.map(i => mlProba(records, idx.filter(j => j !== i), i, classes, cfg, cache))
}

export interface OuterPrediction {
  id: string
  title: string
  trueLabel: string
  majority: string
  rulesOnly: string
  mlOnly: string
  mlTop: number
  /** fold-specific rule scores and ML probabilities of the test entry, aligned to `classes` */
  ruleVector: number[]
  mlVector: number[]
  hybridFixed: string
  hybridFixedTop: number
  hybridNested: string
  hybridNestedTop: number
  selection: Selection
}

export interface NestedCvResult {
  classes: string[]
  n: number
  fixed: { weight: number; threshold: number }
  selectionConfig: SelectionConfig
  predictions: OuterPrediction[]
  durationMs: number
}

/**
 * Runs the outer leave-one-out loop. `fixed` is the configuration used in production before the
 * revision (w = 0.5, τ = 0.35), evaluated on the same outer folds for comparison.
 */
export function runNestedCv(
  records: EvalRecord[],
  {
    cfg = DEFAULT_TRAINER_CONFIG,
    sel = DEFAULT_SELECTION,
    fixed = { weight: 0.5, threshold: 0.35 },
    onProgress,
    cache,
    recordsForFold,
  }: {
    cfg?: TrainerConfig
    sel?: SelectionConfig
    fixed?: { weight: number; threshold: number }
    onProgress?: (done: number, total: number) => void
    cache?: MlCache
    /**
     * Fold-specific rule scores: called with the outer test index; returns all records with rule scores
     * computed as if the test entry had never been seen (e.g. rule terms that occur only in the test
     * entry removed). Texts and labels must be unchanged. Defaults to `records`.
     */
    recordsForFold?: (testIndex: number) => EvalRecord[]
  } = {}
): NestedCvResult {
  const started = Date.now()
  const classes = Array.from(new Set(records.map(r => r.label))).sort()
  const ruleVec = (r: EvalRecord) => classes.map(c => r.ruleScores[c] ?? 0)
  const all = records.map((_, i) => i)
  const predictions: OuterPrediction[] = []

  for (const i of all) {
    const trainIdx = all.filter(j => j !== i)
    const fold = recordsForFold ? recordsForFold(i) : records
    const rec = fold[i]

    // majority class of the training entries (ties → alphabetical)
    const counts = new Map<string, number>()
    trainIdx.forEach(j => counts.set(records[j].label, (counts.get(records[j].label) || 0) + 1))
    const majority = Array.from(counts).sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))[0][0]

    // inner: out-of-fold ML probabilities for the training entries, then choose (w, τ)
    const innerMl = looMlProba(records, trainIdx, classes, cfg, cache)
    const selection = selectWeightAndThreshold(trainIdx.map(j => records[j].label), trainIdx.map(j => ruleVec(fold[j])), innerMl, classes, sel, trainIdx.map(j => fold[j].ruleFired))

    // outer test: refit on all training entries
    const ml = mlProba(records, trainIdx, i, classes, cfg, cache)
    const rule = ruleVec(rec)
    const fixedD = decide(blend(rule, ml, fixed.weight, rec.ruleFired), classes, fixed.threshold)
    const nestedD = decide(blend(rule, ml, selection.weight, rec.ruleFired), classes, selection.threshold)

    predictions.push({
      id: rec.id,
      title: rec.title,
      trueLabel: rec.label,
      majority,
      rulesOnly: rec.ruleFired ? classes[argmax(rule)] : ABSTAIN,
      mlOnly: classes[argmax(ml)],
      mlTop: round4(Math.max(...ml)),
      ruleVector: rule.map(round4),
      mlVector: ml.map(round4),
      hybridFixed: fixedD.label,
      hybridFixedTop: round4(fixedD.top),
      hybridNested: nestedD.label,
      hybridNestedTop: round4(nestedD.top),
      selection,
    })
    onProgress?.(i + 1, records.length)
  }
  return { classes, n: records.length, fixed, selectionConfig: sel, predictions, durationMs: Date.now() - started }
}

/**
 * The configuration to deploy: the same selection procedure applied to ALL entries (leave-one-out
 * ML probabilities over the full set). Nested CV estimates how well this procedure generalises;
 * the deployed values come from running the procedure once on everything.
 */
export function finalSelection(records: EvalRecord[], cfg: TrainerConfig = DEFAULT_TRAINER_CONFIG, sel: SelectionConfig = DEFAULT_SELECTION, cache?: MlCache): Selection & { classes: string[]; mlLoo: number[][] } {
  const classes = Array.from(new Set(records.map(r => r.label))).sort()
  const all = records.map((_, i) => i)
  const ml = looMlProba(records, all, classes, cfg, cache)
  const s = selectWeightAndThreshold(records.map(r => r.label), records.map(r => classes.map(c => r.ruleScores[c] ?? 0)), ml, classes, sel, records.map(r => r.ruleFired))
  return { ...s, classes, mlLoo: ml }
}

/** Sensitivity of the deployed selection to the abstention cost c. */
export function selectionSensitivity(records: EvalRecord[], costs: number[], cfg: TrainerConfig = DEFAULT_TRAINER_CONFIG, sel: SelectionConfig = DEFAULT_SELECTION, cache?: MlCache) {
  const classes = Array.from(new Set(records.map(r => r.label))).sort()
  const all = records.map((_, i) => i)
  const ml = looMlProba(records, all, classes, cfg, cache)
  const rule = records.map(r => classes.map(c => r.ruleScores[c] ?? 0))
  return costs.map(c => ({ abstainCost: c, ...selectWeightAndThreshold(records.map(r => r.label), rule, ml, classes, { ...sel, abstainCost: c }, records.map(r => r.ruleFired)) }))
}
