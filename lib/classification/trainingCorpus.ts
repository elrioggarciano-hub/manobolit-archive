// Ground-Truth Training Corpus for Supervised Machine Learning
// Synthesizes authenticated field records from Catipay & Curato (2024) and Maravilla (2024).

import corpusData from '../../data/training-corpus.json'

export type TrainingDocSource = 'archive-verbatim' | 'author-written'

export interface TrainingDocument {
  id: string
  text: string
  /** A genre code of the taxonomy (CategoryDefinition table, type GENRE). */
  genre: string
  themes: string[]
  provenance: string
  source: TrainingDocSource
  citation?: string
  archiveEntryId?: string
  /** True when this doc duplicates an archive field record; excluded from training to avoid evaluation leakage. */
  overlapsArchive?: boolean
}

/**
 * Default (fallback) training corpus. The data lives in data/training-corpus.json, not in code.
 * At runtime the authoritative corpus is the TrainingCorpusDocument table (see corpusStore.ts);
 * this file is used to seed that table and as a fallback when the database is unreachable.
 */
export const TRAINING_CORPUS: TrainingDocument[] = corpusData as TrainingDocument[]

/**
 * Genres the classifier predicts are DERIVED FROM THE DATA: every genre with at least
 * MIN_EXAMPLES_PER_GENRE human-verified entries (same rule as the Colab notebook). Adding verified entries
 * of a new genre makes it active automatically — no code change. No genre is named in the code: the
 * taxonomy (its codes and their order) comes from the CategoryDefinition table, see setTaxonomyOrder().
 */
export const MIN_EXAMPLES_PER_GENRE = 2

/**
 * Order of the genre codes in the taxonomy (CategoryDefinition, by creation date). Loaded from the database
 * with the training corpus (corpusStore.loadTrainingCorpus); it fixes the order of the model classes so that
 * every run is reproducible. Genres not in the taxonomy follow in order of first appearance.
 */
let taxonomyOrder: string[] = []

export function setTaxonomyOrder(codes: string[]): void {
  if (codes.length > 0) taxonomyOrder = codes.map(c => c.toUpperCase())
}

export function getTaxonomyOrder(): readonly string[] {
  return taxonomyOrder
}

function orderedQualifying(labels: string[], min: number): string[] {
  const counts: Record<string, number> = {}
  for (const l of labels) if (l) counts[l] = (counts[l] || 0) + 1
  const known = taxonomyOrder.filter(g => (counts[g] || 0) >= min)
  const extra = Object.keys(counts).filter(g => !taxonomyOrder.includes(g) && g !== 'UNCLASSIFIED' && counts[g] >= min)
  return [...known, ...extra]
}

/** Fallback genres, only used when no verified data can be read: those of the fallback corpus. */
export const DEFAULT_ACTIVE_GENRES: readonly string[] = orderedQualifying(TRAINING_CORPUS.map(d => d.genre), 1)
/** @deprecated use the genres carried by the trained models (models.genres) or DEFAULT_ACTIVE_GENRES */
export const ACTIVE_GENRES = DEFAULT_ACTIVE_GENRES

/** Genres with enough verified examples, in taxonomy order; falls back to the defaults if fewer than two qualify. */
export function deriveActiveGenres(labels: string[], min: number = MIN_EXAMPLES_PER_GENRE): string[] {
  const genres = orderedQualifying(labels, min)
  return genres.length >= 2 ? genres : [...DEFAULT_ACTIVE_GENRES]
}
