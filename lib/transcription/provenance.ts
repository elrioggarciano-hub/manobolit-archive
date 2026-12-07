// Transcription provenance (client-safe): where an entry's Manobo transcription came from.
// Stored on LiteratureEntry (migration 20261204_revision_phase5). NULL means "not recorded" — the
// entries that existed before the revision are left NULL rather than guessed.

export const TRANSCRIPTION_SOURCES = ['SOURCE_DOCUMENT', 'MANUAL_FROM_RECORDING', 'AUTOMATIC_REVIEWED', 'AUTOMATIC_DRAFT'] as const
export type TranscriptionSource = (typeof TRANSCRIPTION_SOURCES)[number]

export const TRANSCRIPTION_SOURCE_LABEL: Record<TranscriptionSource, string> = {
  SOURCE_DOCUMENT: 'Copied from the source study or document',
  MANUAL_FROM_RECORDING: 'Typed by a person while listening to the recording',
  AUTOMATIC_REVIEWED: 'Speech-recognition draft, corrected by a person who listened to the recording',
  AUTOMATIC_DRAFT: 'Speech-recognition draft, NOT yet reviewed',
}

export interface ProvenanceInput {
  transcriptionSource?: unknown
  transcribedBy?: unknown
  transcribedAt?: unknown
  transcriptionNotes?: unknown
}

export interface ProvenanceData {
  transcriptionSource: TranscriptionSource | null
  transcribedBy: string | null
  transcribedAt: Date | null
  transcriptionNotes: string | null
}

/** Validates the provenance fields of an entry save. Returns the data to store, or an error message. */
export function parseProvenance(body: ProvenanceInput, hasTranscription: boolean): { data: ProvenanceData } | { error: string } {
  const src = typeof body.transcriptionSource === 'string' && body.transcriptionSource.trim() ? body.transcriptionSource.trim() : null
  if (src && !(TRANSCRIPTION_SOURCES as readonly string[]).includes(src)) {
    return { error: `transcriptionSource must be one of ${TRANSCRIPTION_SOURCES.join(', ')}` }
  }
  const by = typeof body.transcribedBy === 'string' && body.transcribedBy.trim() ? body.transcribedBy.trim().slice(0, 200) : null
  const notes = typeof body.transcriptionNotes === 'string' && body.transcriptionNotes.trim() ? body.transcriptionNotes.trim().slice(0, 2000) : null
  let at: Date | null = null
  if (typeof body.transcribedAt === 'string' && body.transcribedAt.trim()) {
    at = new Date(body.transcribedAt)
    if (isNaN(at.getTime())) return { error: 'transcribedAt is not a valid date' }
  }
  if (src && !hasTranscription) return { error: 'A transcription source was given but the transcription is empty' }
  if ((src === 'MANUAL_FROM_RECORDING' || src === 'AUTOMATIC_REVIEWED') && !by) {
    return { error: 'Name the person who transcribed or reviewed the transcription' }
  }
  return { data: { transcriptionSource: src as TranscriptionSource | null, transcribedBy: by, transcribedAt: at, transcriptionNotes: notes } }
}

/** An unreviewed machine transcription must not become verified training/evaluation data. */
export function verificationBlockedReason(entry: { transcriptionSource?: string | null }): string | null {
  return entry.transcriptionSource === 'AUTOMATIC_DRAFT'
    ? 'The transcription is an unreviewed speech-recognition draft. Listen to the recording, correct the transcription and mark it as reviewed before verifying this entry.'
    : null
}
