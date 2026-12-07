// Classification metrics computed from predictions and ground-truth labels (never entered by hand).
//
// Definitions (documented in the manuscript, Chapter 3 "Evaluation Procedure"):
//   per class c: precision = TP / (TP + FP), recall = TP / (TP + FN), F1 = 2PR / (P + R)  (0 when undefined)
//   accuracy  = correct / N            (an abstention "UNCLASSIFIED" counts as incorrect)
//   macro avg = unweighted mean over the true classes
//   weighted  = mean weighted by class support
//   micro     = precision TP/answered, recall TP/N, F1 their harmonic mean (equals accuracy when nothing abstains)
//   coverage  = answered / N; accuracyOnAnswered = correct / answered
// Confusion matrix rows = true class, columns = predicted class (+ an UNCLASSIFIED column if any abstained).

export const ABSTAIN = 'UNCLASSIFIED'

export interface ClassMetrics { precision: number; recall: number; f1: number; support: number }

export interface MetricSet {
  n: number
  labels: string[]
  accuracy: number
  macroPrecision: number
  macroRecall: number
  macroF1: number
  weightedPrecision: number
  weightedRecall: number
  weightedF1: number
  microPrecision: number
  microRecall: number
  microF1: number
  coverage: number
  accuracyOnAnswered: number | null
  perClass: Record<string, ClassMetrics>
  confusion: { labels: string[]; columns: string[]; matrix: number[][] }
}

const r4 = (x: number) => Math.round(x * 10000) / 10000
const safe = (a: number, b: number) => (b > 0 ? a / b : 0)

export function computeMetrics(yTrue: string[], yPred: string[], labelOrder?: string[]): MetricSet {
  if (yTrue.length !== yPred.length) throw new Error('yTrue and yPred differ in length')
  const n = yTrue.length
  const labels = labelOrder?.length ? labelOrder : Array.from(new Set(yTrue)).sort()
  const perClass: Record<string, ClassMetrics> = {}
  let mp = 0, mr = 0, mf = 0, wp = 0, wr = 0, wf = 0
  for (const c of labels) {
    const tp = yTrue.filter((t, i) => t === c && yPred[i] === c).length
    const fp = yPred.filter((p, i) => p === c && yTrue[i] !== c).length
    const support = yTrue.filter(t => t === c).length
    const fn = support - tp
    const precision = safe(tp, tp + fp)
    const recall = safe(tp, tp + fn)
    const f1 = safe(2 * precision * recall, precision + recall)
    perClass[c] = { precision: r4(precision), recall: r4(recall), f1: r4(f1), support }
    mp += precision; mr += recall; mf += f1
    wp += precision * support; wr += recall * support; wf += f1 * support
  }
  const k = labels.length || 1
  const correct = yTrue.filter((t, i) => t === yPred[i]).length
  const answered = yPred.filter(p => p !== ABSTAIN).length
  const microP = safe(correct, answered)
  const microR = safe(correct, n)
  const columns = yPred.some(p => p === ABSTAIN) ? [...labels, ABSTAIN] : [...labels]
  const matrix = labels.map(t => columns.map(p => yTrue.filter((v, i) => v === t && yPred[i] === p).length))
  return {
    n,
    labels,
    accuracy: r4(safe(correct, n)),
    macroPrecision: r4(mp / k),
    macroRecall: r4(mr / k),
    macroF1: r4(mf / k),
    weightedPrecision: r4(safe(wp, n)),
    weightedRecall: r4(safe(wr, n)),
    weightedF1: r4(safe(wf, n)),
    microPrecision: r4(microP),
    microRecall: r4(microR),
    microF1: r4(safe(2 * microP * microR, microP + microR)),
    coverage: r4(safe(answered, n)),
    accuracyOnAnswered: answered ? r4(correct / answered) : null,
    perClass,
    confusion: { labels, columns, matrix },
  }
}
