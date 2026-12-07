// The genre decision, computed the same way for every caller:
//   - POST /api/classify (Classification page);
//   - the classification saved when an entry is created or edited (POST/PUT /api/entries).
// Before Phase 7 the second path used a separate blend (ruleMlBlend.ts) without the score card or the
// minimum-text rule, so a stored result could differ from what the Classification page showed.
import { classifyEntry, EntryLike } from './engine'
import { AlgorithmMode } from './hybrid'
import { ensureActiveModels, ActiveModels } from './retrain'
import { getActiveTrainedModel, predictWithCompiled, CompiledModel, TrainedPrediction } from './trainedModel'
import { buildScoreCard, ScoreCard } from './decision'
import { getBaseLexicon } from '../translation/lexiconStore'
import { dialectVariantGroups } from '../translation/lexicon'

export interface DecisionModels {
  activeModels: ActiveModels & { dialectVariants: ReturnType<typeof dialectVariantGroups> }
  trainedModel: CompiledModel | null
}

/** Rule base, in-app models, dialect variants (for fuzzy rule matching) and the active trained model. */
export async function loadDecisionModels(): Promise<DecisionModels> {
  // Only the lexicon entries are needed (dialect variants), not the Bible attestation index
  const lexicon = await getBaseLexicon()
  const activeModels = { ...(await ensureActiveModels()), dialectVariants: dialectVariantGroups(lexicon) }
  const trainedModel = await getActiveTrainedModel()
  return { activeModels, trainedModel }
}

export interface DecisionInput {
  transcription?: string | null
  translation?: string | null
  /** Free text when no separate transcription/translation is given */
  text?: string | null
  additionalContext?: string | null
  algorithmMode?: AlgorithmMode
}

export interface GenreDecision {
  scoreCard: ScoreCard
  /** The trained model's own prediction (null when no model is active) */
  trained: TrainedPrediction | null
  /** Rules + in-app learned models (themes, location, explanations) */
  result: ReturnType<typeof classifyEntry>
  /** Rule engine alone: the rule scores used in the score card */
  ruleOnly: ReturnType<typeof classifyEntry>
  genreRuleIds: Set<string>
  /** 'RULES_PLUS_COLAB_MODEL' when a trained model is active, else 'RULES_PLUS_LEARNED_ENSEMBLE' */
  source: 'RULES_PLUS_COLAB_MODEL' | 'RULES_PLUS_LEARNED_ENSEMBLE'
  /** Trained model version, or the in-app snapshot id */
  modelVersion: string
}

export function decideGenre(entryLike: EntryLike, input: DecisionInput, models: DecisionModels, snapshotId: string): GenreDecision {
  const { activeModels, trainedModel } = models
  const additionalContext = input.additionalContext || ''

  // ML score: the trained model's probabilities, or the in-app learned ensemble when none is active
  const trained = trainedModel
    ? predictWithCompiled(trainedModel, {
        transcription: input.transcription || additionalContext || '',
        translation: input.translation || input.text || '',
      })
    : null
  const result = classifyEntry(entryLike, additionalContext, 'ALL', input.algorithmMode ?? 'HYBRID_ENSEMBLE', activeModels)
  // Rule score: the rule engine alone (database rule base)
  const ruleOnly = classifyEntry(entryLike, additionalContext, 'ALL', 'RULE_BASED', activeModels)

  const genreRuleIds = new Set(activeModels.rules.genre.map(r => r.id))
  const ruleFired = Object.entries(ruleOnly.ruleDetails).some(([id, d]) => genreRuleIds.has(id) && d.confidence > 0)
  const learned = result.algorithmicBreakdown?.learnedDistribution || {}
  const rawText = input.text || [input.transcription, input.translation, additionalContext].filter(Boolean).join(' ')

  const scoreCard = buildScoreCard({
    ruleScores: ruleOnly.genre.allScores,
    mlScores: trained ? trained.probabilities : Object.entries(learned).map(([genre, probability]) => ({ genre, probability })),
    ruleFired,
    text: [input.transcription, input.translation].filter(Boolean).join(' ') || rawText,
    mlSource: trained ? 'TRAINED_MODEL' : 'IN_APP_ENSEMBLE',
  })

  return {
    scoreCard,
    trained,
    result,
    ruleOnly,
    genreRuleIds,
    source: trained ? 'RULES_PLUS_COLAB_MODEL' : 'RULES_PLUS_LEARNED_ENSEMBLE',
    modelVersion: trained ? trained.modelVersion : snapshotId,
  }
}

export interface StoredEntryText {
  title?: string | null
  manoboTitle?: string | null
  englishTitle?: string | null
  transcription?: string | null
  translation?: string | null
  communityLocation?: string | null
  municipality?: string | null
  barangay?: string | null
}

/**
 * The input the Classification page sends for an archive entry (ClassificationClient → POST /api/classify):
 * the oral text and its English translation, with the transcription as context. Using it for the saved
 * classification makes the stored result equal to what the page shows for the same entry.
 */
export function entryDecisionInput(e: StoredEntryText): { entryLike: EntryLike; input: DecisionInput } {
  const text = [e.transcription, e.translation].filter(Boolean).join(' ')
  return {
    entryLike: {
      title: e.title ?? undefined,
      manoboTitle: e.manoboTitle,
      englishTitle: e.englishTitle,
      content: text,
      transcription: e.transcription,
      translation: e.translation,
      communityLocation: e.communityLocation,
      municipality: e.municipality,
      barangay: e.barangay,
    },
    input: { transcription: e.transcription, translation: e.translation, text, additionalContext: e.transcription },
  }
}

/** What is stored with a saved classification: the full score card, so every view can show rule, ML and final. */
export function serializeScoreCard(sc: ScoreCard): string {
  return JSON.stringify(sc)
}
