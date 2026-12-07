// The genre decision and its score card (pure functions; client-safe).
//
//   final(g) = w · rule(g) + (1 − w) · ml(g)
//     rule(g): rule score, softmax-normalised (T = 0.25) over the genres with verified data
//     ml(g):   probability from the trained model (or the in-app learned ensemble when none is active)
//     w = 0 when no genre rule matched the text: the rule part then carries no evidence (every genre gets
//     the same rule score), and keeping its weight only lowered every final score below the threshold, so
//     a new text without archive keywords was never answered (hold-out test of 2026-12-07). Since that date
//     the ML score alone decides in that case; the threshold is unchanged.
//   decision = argmax_g final(g), unless an abstention reason applies → UNCLASSIFIED
//
// "Confidence" is final(top): a blended score between 0 and 1. It is NOT a calibrated probability
// of being correct; the evaluation reports how often answers at each score level were correct.

export type DecisionSource = 'FIXED_A_PRIORI' | 'NESTED_CV'

export interface DecisionConfig {
  ruleWeight: number
  threshold: number
  rulesProfile: 'framework-only' | 'framework-strict'
  /** Minimum number of words of oral text before the system answers (policy, not tuned) */
  minWords: number
  source: DecisionSource
  /** EvaluationRun that justified the values (when source = NESTED_CV) */
  evaluationRunId?: string
  note: string
}

/**
 * Values in production. The nested cross-validation of 2026-12-04 (EvaluationRun records, see
 * docs/revision/03-phase3-progress.md) selects w = 0.2, τ = 0 for the framework-only rule profile.
 * They are NOT applied until the researcher approves the change; until then the pre-revision values stay.
 */
export const DECISION_CONFIG: DecisionConfig = {
  ruleWeight: 0.5,
  threshold: 0.35,
  rulesProfile: 'framework-only',
  minWords: 3,
  source: 'FIXED_A_PRIORI',
  note: 'w = 0.5 and τ = 0.35, set a priori; w = 0 when no genre rule matches (since 2026-12-07).',
}

export type AbstentionReason = 'TOO_LITTLE_TEXT' | 'BELOW_THRESHOLD'
export type EvidenceFlag = 'NO_RULE_EVIDENCE' | 'RULES_AND_ML_DISAGREE' | 'IN_APP_ENSEMBLE'

export interface ScoreRow {
  genre: string
  ruleScore: number
  mlScore: number
  /** w · ruleScore */
  ruleContribution: number
  /** (1 − w) · mlScore */
  mlContribution: number
  final: number
}

export interface ScoreCard {
  rows: ScoreRow[] // sorted by final, descending
  weights: { rule: number; ml: number }
  formula: string
  top: ScoreRow | null
  runnerUp: ScoreRow | null
  margin: number
  confidence: number
  threshold: number
  decision: string // genre code or 'UNCLASSIFIED'
  abstained: boolean
  abstentionReasons: AbstentionReason[]
  flags: EvidenceFlag[]
  ruleTop: string | null
  mlTop: string | null
  mlSource: 'TRAINED_MODEL' | 'IN_APP_ENSEMBLE'
  wordCount: number
  config: Pick<DecisionConfig, 'source' | 'evaluationRunId' | 'note' | 'rulesProfile' | 'minWords'>
  confidenceNote: string
}

const r3 = (x: number) => Math.round(x * 1000) / 1000

export function countWords(text: string): number {
  return (text.match(/[\p{L}\p{N}][\p{L}\p{N}'’-]*/gu) || []).length
}

export function buildScoreCard(input: {
  ruleScores: { genre: string; confidence: number }[]
  mlScores: { genre: string; probability: number }[]
  ruleFired: boolean
  text: string
  mlSource: ScoreCard['mlSource']
  config?: DecisionConfig
}): ScoreCard {
  const cfg = input.config ?? DECISION_CONFIG
  // No genre rule matched → the rule part has no evidence → weight 0 (see the header)
  const w = input.ruleFired ? cfg.ruleWeight : 0
  const rule = new Map(input.ruleScores.map(r => [r.genre, r.confidence]))
  const ml = new Map(input.mlScores.map(p => [p.genre, p.probability]))
  const genres = Array.from(new Set([...input.mlScores.map(p => p.genre), ...input.ruleScores.map(r => r.genre)]))
  const rows: ScoreRow[] = genres
    .map(genre => {
      const rs = rule.get(genre) ?? 0
      const ms = ml.get(genre) ?? 0
      return { genre, ruleScore: r3(rs), mlScore: r3(ms), ruleContribution: r3(w * rs), mlContribution: r3((1 - w) * ms), final: r3(w * rs + (1 - w) * ms) }
    })
    .sort((a, b) => b.final - a.final || a.genre.localeCompare(b.genre))

  const top = rows[0] ?? null
  const runnerUp = rows[1] ?? null
  const wordCount = countWords(input.text)
  const reasons: AbstentionReason[] = []
  if (wordCount < cfg.minWords) reasons.push('TOO_LITTLE_TEXT')
  if (!top || top.final < cfg.threshold) reasons.push('BELOW_THRESHOLD')

  const best = (m: Map<string, number>) => {
    let g: string | null = null
    let v = -1
    m.forEach((val, k) => { if (val > v) { v = val; g = k } })
    return g
  }
  const ruleTop = input.ruleFired ? best(rule) : null
  const mlTop = best(ml)
  const flags: EvidenceFlag[] = []
  if (!input.ruleFired) flags.push('NO_RULE_EVIDENCE')
  if (ruleTop && mlTop && ruleTop !== mlTop) flags.push('RULES_AND_ML_DISAGREE')
  if (input.mlSource === 'IN_APP_ENSEMBLE') flags.push('IN_APP_ENSEMBLE')

  const abstained = reasons.length > 0
  return {
    rows,
    weights: { rule: w, ml: r3(1 - w) },
    formula: `final = ${w} × rule score + ${r3(1 - w)} × ML score${input.ruleFired ? '' : ` (no genre rule matched, so the rule weight ${cfg.ruleWeight} is set to 0)`}; answer = highest final score${cfg.threshold > 0 ? `, if it is at least ${cfg.threshold}` : ''}`,
    top,
    runnerUp,
    margin: top && runnerUp ? r3(top.final - runnerUp.final) : top ? top.final : 0,
    confidence: top?.final ?? 0,
    threshold: cfg.threshold,
    decision: abstained || !top ? 'UNCLASSIFIED' : top.genre,
    abstained,
    abstentionReasons: reasons,
    flags,
    ruleTop,
    mlTop,
    mlSource: input.mlSource,
    wordCount,
    config: { source: cfg.source, evaluationRunId: cfg.evaluationRunId, note: cfg.note, rulesProfile: cfg.rulesProfile, minWords: cfg.minWords },
    confidenceNote: 'Confidence is the blended score of the chosen genre (0–1). It is not a calibrated probability of being correct.',
  }
}

export const ABSTENTION_TEXT: Record<AbstentionReason, string> = {
  TOO_LITTLE_TEXT: 'The text is too short to classify.',
  BELOW_THRESHOLD: 'No genre reached the minimum score; the entry is sent to a human reviewer.',
}

export const FLAG_TEXT: Record<EvidenceFlag, string> = {
  NO_RULE_EVIDENCE: 'No genre rule matched, so the decision rests on the machine-learning model alone.',
  RULES_AND_ML_DISAGREE: 'The rules and the machine-learning model point to different genres.',
  IN_APP_ENSEMBLE: 'No trained model is active; the in-app learned models were used instead.',
}
