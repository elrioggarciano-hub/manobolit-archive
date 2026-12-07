// Rule-based + machine-learning decision (used by lib/classification/mlClient.ts).
// final(genre) = RULE_WEIGHT × rule score (Eugenio/Andres rules, softmax-normalised)
//              + (1 − RULE_WEIGHT) × probability from the Colab-trained model.
// /api/classify now builds its decision with lib/classification/decision.ts (buildScoreCard), which
// uses the same formula and exposes every term of it.
// Evaluation (docs/revision/evidence/phase3/nested-cv-results.txt, 22 verified entries, 2026-12-04):
// the earlier 90.9% is the argmax of this blend at w = 0.5 with the production rule profile, on
// entries the rule terms were partly written from; with the 0.35 threshold it answers 77.3% of
// entries. When rule terms found only in the held-out entry are removed, the blend at w = 0.5 scores
// 72.7% (framework-only) or 54.5% (strict), against 72.7% for the trained model alone.

import { RULE_WEIGHT } from './hybrid'

export interface BlendResult {
  genre: string
  confidence: number
  isUnclassified: boolean
  distribution: { genre: string; confidence: number }[]
}

export function blendRulesWithModel(
  ruleScores: { genre: string; confidence: number }[],
  modelProbabilities: { genre: string; probability: number }[],
  unclassifiedThreshold: number,
  ruleWeight: number = RULE_WEIGHT
): BlendResult {
  const genres = Array.from(new Set([...modelProbabilities.map(p => p.genre), ...ruleScores.map(r => r.genre)]))
  const rule = new Map(ruleScores.map(r => [r.genre, r.confidence]))
  const model = new Map(modelProbabilities.map(p => [p.genre, p.probability]))
  const distribution = genres
    .map(genre => ({
      genre,
      confidence: Math.round((ruleWeight * (rule.get(genre) ?? 0) + (1 - ruleWeight) * (model.get(genre) ?? 0)) * 1000) / 1000,
    }))
    .sort((a, b) => b.confidence - a.confidence)
  const top = distribution[0] ?? { genre: 'UNCLASSIFIED', confidence: 0 }
  const isUnclassified = top.confidence < unclassifiedThreshold
  return { genre: isUnclassified ? 'UNCLASSIFIED' : top.genre, confidence: top.confidence, isUnclassified, distribution }
}
