// Saves evaluation runs (EvaluationRun + EvaluationResult) with a fingerprinted dataset version.
import crypto from 'crypto'
import { prisma } from '../database/prisma'
import { computeMetrics } from './metrics'

export interface DatasetRecord { id: string; title?: string; label: string; group?: string; contentHash?: string }

export interface SystemPredictions {
  system: 'MAJORITY' | 'ML_ONLY' | 'RULES_STRICT' | 'RULES_FRAMEWORK' | 'HYBRID' | string
  /** one prediction per dataset record, same order; 'UNCLASSIFIED' for an abstention */
  predicted: string[]
  scores?: (number | null)[]
}

export function datasetFingerprint(task: string, records: DatasetRecord[]): string {
  const canonical = [...records].sort((a, b) => a.id.localeCompare(b.id)).map(r => [r.id, r.label, r.contentHash || '', r.group || ''])
  return crypto.createHash('sha256').update(JSON.stringify({ task, canonical })).digest('hex')
}

export async function upsertDatasetVersion(task: string, description: string, records: DatasetRecord[]) {
  const fingerprint = datasetFingerprint(task, records)
  const labelCounts: Record<string, number> = {}
  records.forEach(r => { labelCounts[r.label] = (labelCounts[r.label] || 0) + 1 })
  return prisma.datasetVersion.upsert({
    where: { fingerprint },
    update: {},
    create: { fingerprint, task, description, size: records.length, labelCounts: JSON.stringify(labelCounts), records: JSON.stringify(records) },
  })
}

export async function saveEvaluationRun(run: {
  task: 'GENRE' | 'THEME' | 'TRANSLATION'
  protocol: 'LOOCV' | 'GROUPED_KFOLD' | 'HOLDOUT_TEST' | 'NESTED_CV'
  datasetDescription: string
  records: DatasetRecord[]
  modelVersion?: string
  trainSize: number
  testSize: number
  config: Record<string, unknown>
  notes?: string
  triggeredBy?: string
  durationMs?: number
  systems: SystemPredictions[]
  labelOrder?: string[]
}) {
  const ds = await upsertDatasetVersion(run.task, run.datasetDescription, run.records)
  const yTrue = run.records.map(r => r.label)
  return prisma.evaluationRun.create({
    data: {
      task: run.task,
      protocol: run.protocol,
      datasetVersionId: ds.id,
      modelVersion: run.modelVersion,
      trainSize: run.trainSize,
      testSize: run.testSize,
      config: JSON.stringify(run.config),
      notes: run.notes,
      triggeredBy: run.triggeredBy || 'system',
      durationMs: run.durationMs,
      results: {
        create: run.systems.map(s => {
          const m = computeMetrics(yTrue, s.predicted, run.labelOrder)
          return {
            system: s.system,
            accuracy: m.accuracy,
            macroPrecision: m.macroPrecision,
            macroRecall: m.macroRecall,
            macroF1: m.macroF1,
            weightedPrecision: m.weightedPrecision,
            weightedRecall: m.weightedRecall,
            weightedF1: m.weightedF1,
            microF1: m.microF1,
            coverage: m.coverage,
            accuracyOnAnswered: m.accuracyOnAnswered,
            labels: JSON.stringify(m.labels),
            confusionMatrix: JSON.stringify(m.confusion),
            perClass: JSON.stringify(m.perClass),
            predictions: JSON.stringify(run.records.map((r, i) => ({ id: r.id, title: r.title, trueLabel: r.label, predicted: s.predicted[i], score: s.scores?.[i] ?? null }))),
          }
        }),
      },
    },
    include: { results: true },
  })
}
