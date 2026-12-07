import { NextRequest, NextResponse } from 'next/server'
import { classifyEntry, EntryLike } from '@/lib/classification/engine'
import { AlgorithmMode } from '@/lib/classification/hybrid'
import { getLatestSnapshot } from '@/lib/classification/retrain'
import { prisma } from '@/lib/database/prisma'
import { loadDecisionModels, decideGenre, serializeScoreCard } from '@/lib/classification/decide'
import { ruleIndex } from '@/lib/classification/rules'
import { DECISION_CONFIG } from '@/lib/classification/decision'
import { resolveLocation } from '@/lib/classification/location'
import { locateTerms, TermHit } from '@/lib/classification/highlight'
import { getGazetteer } from '@/lib/geoStore'
import { explainClassification, toExplainLang, ExplanationEvidence } from '@/lib/classification/explain'

// POST /api/classify
// Rule-based genre/theme classification (Eugenio 1996 / Andres 1985 rule base stored in the database)
// combined with machine learning: rule scores are blended with the Colab-trained model's probabilities
// (or with the in-app learned models when no Colab model is uploaded). Gemini, if configured, only narrates
// the explanation of the system's decision (see lib/classification/explain.ts).
export async function POST(request: NextRequest) {
  try {
    const body = await request.json()
    const {
      text,
      additionalContext,
      entryId,
      title,
      manoboTitle,
      englishTitle,
      transcription,
      translation,
      content,
      communityLocation,
      barangay,
      municipality,
      province,
      algorithmMode = 'HYBRID_ENSEMBLE',
    } = body

    const rawText = text || [transcription, translation, additionalContext].filter(Boolean).join(' ')
    if (!rawText && !transcription && !translation) {
      return NextResponse.json(
        { error: 'Transcription or translation fields are required for classification' },
        { status: 400 }
      )
    }

    const entryLike: EntryLike = {
      title,
      manoboTitle,
      englishTitle,
      content: content || '',
      transcription,
      translation,
      communityLocation,
      barangay,
      municipality,
      province,
    }

    // Models: rule base (database), in-app learned models, dialect variants, and the Colab-trained model
    const models = await loadDecisionModels()
    const { activeModels, trainedModel } = models
    const snapshot = getLatestSnapshot()

    // The decision: w × rule score + (1 − w) × ML score, with explicit abstention reasons (score card).
    // Same function as the classification saved when an entry is created or edited (lib/classification/decide.ts).
    //   trained  = the Colab-trained model's prediction (ML score), null when no model is active
    //   result   = rules + in-app learned models (themes, location, explanations; ML score when no model is active)
    //   ruleOnly = rule engine alone (Eugenio 1996 / Andres 1985 rule base): the rule score
    const { scoreCard, trained, result, ruleOnly, genreRuleIds, source: finalSource, modelVersion: finalVersion } = decideGenre(
      entryLike,
      { transcription, translation, text: rawText, additionalContext, algorithmMode: algorithmMode as AlgorithmMode },
      models,
      snapshot.id
    )
    const blended = trained ? scoreCard : null

    const finalPredictedGenre = scoreCard.decision
    const finalConfidence = scoreCard.confidence

    // 3a. Explanation of the system's own decision, from the evidence it actually produced (XAI)
    const distribution = scoreCard.rows.map(r => ({ genre: r.genre, confidence: r.final }))
    const finalRule = activeModels.rules.genre.find(r => r.value === finalPredictedGenre)
    const knnForExplain = classifyEntry(entryLike, additionalContext || '', 'ALL', 'KNN_MEMORY', activeModels).algorithmicBreakdown?.knn
    // When explaining an archive entry, never cite the entry itself as "similar"
    const selfId: string | undefined = body.explainEntryId || entryId
    const neighborIds = (knnForExplain?.neighbors || [])
      .filter(n => n.genre === finalPredictedGenre && n.id.startsWith('verified-'))
      .map(n => n.id.slice('verified-'.length))
      .filter(id => id !== selfId)
    // ids of verified entries cited as evidence for themes
    const themeNeighborIds = Array.from(new Set(result.themes.flatMap(t => t.neighborIds || [])))
      .filter(id => id.startsWith('verified-'))
      .map(id => id.slice('verified-'.length))
      .filter(id => id !== selfId)
    const lookupIds = Array.from(new Set([...neighborIds, ...themeNeighborIds]))
    const [definitions, neighborRows, gazetteer, storedEntry] = await Promise.all([
      prisma.categoryDefinition.findMany({ where: { type: 'GENRE' }, select: { code: true, title: true, description: true } }).catch(() => []),
      lookupIds.length
        ? prisma.literatureEntry.findMany({ where: { id: { in: lookupIds } }, select: { id: true, title: true, genre: true } }).catch(() => [])
        : Promise.resolve([] as { id: string; title: string; genre: string }[]),
      getGazetteer(),
      selfId
        ? prisma.literatureEntry.findUnique({ where: { id: selfId }, select: { source: true, communityLocation: true, barangay: true, municipality: true, province: true } }).catch(() => null)
        : Promise.resolve(null),
    ])
    const def = (code: string) => definitions.find(d => d.code === code)
    const label = (code: string) => def(code)?.title || code.charAt(0) + code.slice(1).toLowerCase()
    const second = distribution.find(d => d.genre !== finalPredictedGenre)
    const evidence: ExplanationEvidence = {
      genre: finalPredictedGenre,
      genreLabel: finalPredictedGenre === 'UNCLASSIFIED' ? 'Unclassified' : label(finalPredictedGenre),
      confidence: finalConfidence,
      runnerUp: second ? { genre: second.genre, label: label(second.genre), confidence: second.confidence } : undefined,
      definition: finalPredictedGenre === 'UNCLASSIFIED' ? undefined : def(finalPredictedGenre)?.description,
      ruleName: finalRule?.name,
      ruleTerms: finalRule ? (ruleOnly.ruleDetails[finalRule.id]?.matched || []).map(m => m.term) : [],
      learnedWords: (result.algorithmicBreakdown?.naiveBayes?.featuresByGenre?.[finalPredictedGenre] || []).map(f => f.word),
      similarEntries: neighborIds
        .map(id => neighborRows.find(r => r.id === id))
        .filter((r): r is { id: string; title: string; genre: string } => !!r && r.title !== title)
        .map(r => ({ title: r.title, genre: r.genre })),
      themes: result.themes.map(t => t.value),
      method: blended
        ? 'rule-based classification (Eugenio 1996 / Andres 1985) combined with a machine-learning model trained on verified entries'
        : 'rule-based classification (Eugenio 1996 / Andres 1985) combined with learned models',
      usesTrainedModel: Boolean(blended),
    }
    const explanation = await explainClassification(evidence, toExplainLang(body.lang))

    // 3. Compute individual model predictions and normalized per-model distributions
    const breakdown = result.algorithmicBreakdown
    const candidateGenres = activeModels.genres

    // Classify individual component predictions to measure inter-model agreement
    const nbOnly = classifyEntry(entryLike, additionalContext || '', 'ALL', 'NAIVE_BAYES_ML', activeModels)
    const tfidfOnly = classifyEntry(entryLike, additionalContext || '', 'ALL', 'TF_IDF_VSM', activeModels)
    const charOnly = classifyEntry(entryLike, additionalContext || '', 'ALL', 'CHAR_NGRAM', activeModels)
    const knnOnly = classifyEntry(entryLike, additionalContext || '', 'ALL', 'KNN_MEMORY', activeModels)

    const modelPredictions = {
      ...(trained ? { trainedModel: trained.genre } : {}),
      naiveBayes: nbOnly.genre.value,
      tfidfVsm: tfidfOnly.genre.value,
      charNgram: charOnly.genre.value,
      ruleBased: ruleOnly.genre.value,
      knnMemory: knnOnly.genre.value,
    }

    const predictedValue = finalPredictedGenre

    // Models that agreed with the predicted genre (excluding UNCLASSIFIED unless prediction is UNCLASSIFIED)
    const agreeingModels = Object.entries(modelPredictions)
      .filter(([_, pred]) => pred === predictedValue)
      .map(([name]) => name)

    const perModelScores = {
      ...(trained ? { trainedModel: Object.fromEntries(trained.probabilities.map(p => [p.genre, Math.round(p.probability * 1000) / 1000])) } : {}),
      naiveBayes: Object.fromEntries(nbOnly.genre.allScores.map(s => [s.genre, s.confidence])),
      tfidfVsm: Object.fromEntries(tfidfOnly.genre.allScores.map(s => [s.genre, s.confidence])),
      charNgram: Object.fromEntries(charOnly.genre.allScores.map(s => [s.genre, s.confidence])),
      ruleBased: Object.fromEntries(ruleOnly.genre.allScores.map(s => [s.genre, s.confidence])),
      knnMemory: Object.fromEntries(knnOnly.genre.allScores.map(s => [s.genre, s.confidence])),
      hybrid: Object.fromEntries(result.genre.allScores.map(s => [s.genre, s.confidence])),
    }

    const isUnclassified = predictedValue === 'UNCLASSIFIED'

    // Rule terms that matched, located in the text as written (for highlighting)
    const rIndex = ruleIndex(activeModels.rules)
    const finalThemeRuleIds = new Set(result.themes.map(t => t.ruleId))
    const termHits: TermHit[] = []
    for (const [id, d] of Object.entries(ruleOnly.ruleDetails)) {
      if (!genreRuleIds.has(id) || !d.matched.length) continue
      for (const m of d.matched) termHits.push({ term: m.term, ruleId: id, ruleType: 'GENRE', value: rIndex[id]?.value || id, termType: m.type })
    }
    for (const [id, d] of Object.entries(result.ruleDetails)) {
      if (!finalThemeRuleIds.has(id) || rIndex[id]?.type !== 'THEME') continue
      for (const m of d.matched) termHits.push({ term: m.term, ruleId: id, ruleType: 'THEME', value: rIndex[id].value, termType: m.type })
    }
    const located = locateTerms({ transcription, translation }, termHits)

    // Location by priority: named in the text → recorded metadata → source document → not identified
    const locationResolution = resolveLocation(
      {
        transcription,
        translation,
        source: storedEntry?.source ?? body.source,
        communityLocation: storedEntry?.communityLocation ?? communityLocation,
        barangay: storedEntry?.barangay ?? barangay,
        municipality: storedEntry?.municipality ?? municipality,
        province: storedEntry?.province ?? province,
      },
      gazetteer
    )

    // Theme explanations: which rule terms and/or which similar verified entries support each theme
    const titleOf = (vid: string) => neighborRows.find(r => `verified-${r.id}` === vid)?.title
    const themeExplanations = result.themes.map(t => ({
      value: t.value,
      confidence: t.confidence,
      basis: t.basis || (t.ruleId === 'KNN_THEME' ? 'SIMILAR_ENTRIES' : 'RULE'),
      ruleName: t.ruleId !== 'KNN_THEME' ? rIndex[t.ruleId]?.name : undefined,
      matchedTerms: t.matchedTerms || [],
      similarEntries: (t.neighborIds || []).filter(id => id !== `verified-${selfId}`).map(titleOf).filter((x): x is string => !!x),
      // Disclosures: the entry itself is in the model's memory (in-sample), and/or the vote came from
      // training-corpus documents that are not verified archive entries
      fromThisEntry: Boolean(selfId && (t.neighborIds || []).includes(`verified-${selfId}`)),
      corpusDocuments: (t.neighborIds || []).filter(id => !id.startsWith('verified-')).length,
    }))

    const honestResponse = {
      genre: {
        value: predictedValue,
        confidence: finalConfidence,
        allScores: distribution,
        predictionSource: finalSource,
        modelVersion: finalVersion,
        isUncertain: isUnclassified,
      },
      predictedGenre: predictedValue,
      confidence: finalConfidence,
      overallConfidence: finalConfidence,
      isUnclassified,
      isUncertain: isUnclassified,

      // Truthful Architecture Provenance
      algorithm: trained
        ? `Rule-based classification (Eugenio 1996 / Andres 1985) + ${trainedModel!.artifact.algorithm} trained in Google Colab on human-verified entries`
        : 'Rule-based classification (Eugenio 1996 / Andres 1985) + in-app learned models (Naive Bayes, TF-IDF, Char N-gram, k-NN)',
      ruleWeight: DECISION_CONFIG.ruleWeight,
      // Transparent decision: per-genre rule score, ML score, weights, final score, abstention reasons
      scoreCard,
      highlights: located.highlights,
      unlocatedTerms: located.unlocated,
      locationResolution,
      themeExplanations,
      ruleNames: ruleIndex(activeModels.rules),
      algorithmMode,
      predictionSource: finalSource,
      modelVersion: finalVersion,
      modelSnapshotId: snapshot.id,
      trainedSamples: trained ? trainedModel!.artifact.trainedSamples : snapshot.trainedSamples,
      trainedModelMetrics: trained ? trainedModel!.artifact.metrics?.accuracy : undefined,
      vocabularySize: snapshot.vocabularySize,
      lastRetrainTime: snapshot.createdAt,

      // Model Breakdown & Concordance
      perModelScores,
      modelAgreement: {
        agreeingModels,
        agreementCount: agreeingModels.length,
        totalModels: Object.keys(modelPredictions).length,
        predictions: modelPredictions,
      },

      // Plain-language explanation of the decision (Gemini narrates the evidence; template if unavailable)
      explanation,

      // Nearest human-verified exemplars (explains the k-NN vote)
      nearestVerifiedExemplars: knnOnly.algorithmicBreakdown?.knn?.neighbors ?? [],

      // Linguistic & Domain Features
      themes: result.themes,
      location: result.location,
      rulesApplied: result.rulesApplied,
      ruleDetails: result.ruleDetails,
      algorithmicBreakdown: breakdown,
    }

    // If entryId provided, persist classification audit log to Prisma
    if (entryId) {
      try {
        await prisma.classification.create({
          data: {
            entryId,
            classifiedGenre: predictedValue,
            classifiedThemes: JSON.stringify(result.themes.map(t => t.value)),
            confidenceScore: finalConfidence,
            rulesApplied: JSON.stringify(result.rulesApplied),
            predictionSource: finalSource,
            modelVersion: finalVersion,
            // final (blended) score per genre, as for entries saved through /api/entries; the split is in scoreCard
            probabilities: JSON.stringify(Object.fromEntries(scoreCard.rows.map(r => [r.genre, r.final]))),
            scoreCard: serializeScoreCard(scoreCard),
          },
        })
      } catch (dbErr: any) {
        console.warn('Could not persist classification to database:', dbErr.message)
      }
    }

    return NextResponse.json({ result: honestResponse })
  } catch (error) {
    console.error('POST /api/classify error:', error)
    return NextResponse.json({ error: 'Classification failed' }, { status: 500 })
  }
}
