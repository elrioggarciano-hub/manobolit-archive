// The classification saved when an archive entry is created or edited (POST/PUT /api/entries).
// Since Phase 7 it is the SAME decision as the Classification page (lib/classification/decide.ts):
//   final(g) = w · rule score(g) + (1 − w) · ML score(g), with the score card's abstention rules,
//   ML score = the model trained in Google Colab (MLModelRegistry artifact), or the in-app learned
//   ensemble (NB + TF-IDF + Char N-Gram + k-NN) when no model is active.
// The full score card is returned so it can be stored with the classification.

import { getLatestSnapshot } from './retrain'
import { loadDecisionModels, decideGenre, entryDecisionInput, StoredEntryText } from './decide'
import { ScoreCard } from './decision'

export interface MLPredictionResult {
  predictedGenre: string
  /** final score of the top genre (blended, 0–1; not a calibrated probability) */
  confidence: number
  /** final (blended) score per genre */
  probabilities: Record<string, number>
  scoreCard: ScoreCard
  /** themes and rules from the rules + in-app models, as shown on the Classification page */
  themes: string[]
  rulesApplied: string[]
  predictionSource: 'RULES_PLUS_COLAB_MODEL' | 'RULES_PLUS_LEARNED_ENSEMBLE'
  modelVersion: string
  modelSnapshotId: string
  trainedSamples: number
  isUncertain: boolean
  algorithm: string
  topFeatures: Array<{ feature: string; weight: number }>
}

export async function predictWithML(entry: StoredEntryText): Promise<MLPredictionResult> {
  const models = await loadDecisionModels()
  const snapshot = getLatestSnapshot()
  const { entryLike, input } = entryDecisionInput(entry)
  const d = decideGenre(entryLike, input, models, snapshot.id)
  const sc = d.scoreCard

  const probabilities: Record<string, number> = {}
  for (const r of sc.rows) probabilities[r.genre] = r.final

  const a = models.trainedModel?.artifact
  const topFeatures = a
    ? (sc.abstained ? [] : (a.topFeatures?.[sc.decision] || []).slice(0, 10))
    : (d.result.algorithmicBreakdown?.topFeatures || []).map(f => ({ feature: f.term, weight: Math.round(f.tfidf * 1000) / 1000 }))

  return {
    predictedGenre: sc.decision,
    confidence: sc.confidence,
    probabilities,
    scoreCard: sc,
    themes: d.result.themes.map(t => t.value),
    rulesApplied: d.result.rulesApplied,
    predictionSource: d.source,
    modelVersion: d.modelVersion,
    modelSnapshotId: d.modelVersion,
    trainedSamples: a ? a.trainedSamples : snapshot.trainedSamples,
    isUncertain: sc.abstained,
    algorithm: a
      ? `Rule-based (Eugenio/Andres) + ${a.algorithm} trained in Google Colab`
      : 'Rule-based (Eugenio/Andres) + in-app learned models (Multinomial NB + TF-IDF VSM + Char N-Gram + k-NN)',
    topFeatures,
  }
}
