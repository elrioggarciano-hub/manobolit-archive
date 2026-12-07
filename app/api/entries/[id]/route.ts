import { NextRequest, NextResponse } from 'next/server'
import { revalidatePath, revalidateTag } from 'next/cache'
import { prisma } from '@/lib/database/prisma'
import { predictWithML } from '@/lib/classification/mlClient'
import { serializeScoreCard } from '@/lib/classification/decide'
import { computeContentHash } from '@/lib/classification/contentHash'
import { recordAudit } from '@/lib/audit/auditLog'
import { scanEntryForVocabulary } from '@/lib/lexicon/vocabularyStore'
import { parseProvenance } from '@/lib/transcription/provenance'

// Home/Explore/Classification/Dashboard cache their entry queries under the
// 'entries' tag, so every mutation must invalidate that tag; the entry detail
// page is revalidated by its own specific path.
function revalidateEntryPages(entryId: string) {
  revalidateTag('entries')
  revalidatePath(`/archive/${entryId}`)
}

// GET /api/entries/[id]
export async function GET(
  request: NextRequest,
  { params }: { params: { id: string } }
) {
  try {
    const entry = await prisma.literatureEntry.findUnique({
      where: { id: params.id },
      include: { classifications: { orderBy: { timestamp: 'desc' }, take: 1 } },
    })

    if (!entry) {
      return NextResponse.json({ error: 'Entry not found' }, { status: 404 })
    }

    return NextResponse.json({
      entry: {
        ...entry,
        themes: JSON.parse(entry.themes || '[]'),
        culturalElements: JSON.parse(entry.culturalElements || '[]'),
        classifications: entry.classifications.map(c => ({
          ...c,
          classifiedThemes: JSON.parse(c.classifiedThemes || '[]'),
          rulesApplied: JSON.parse(c.rulesApplied || '[]'),
        })),
      },
    })
  } catch (error) {
    console.error('GET /api/entries/[id] error:', error)
    return NextResponse.json({ error: 'Failed to fetch entry' }, { status: 500 })
  }
}

// PUT /api/entries/[id] — update entry with ManoboLit Lexicon auto-translation
export async function PUT(
  request: NextRequest,
  { params }: { params: { id: string } }
) {
  try {
    const body = await request.json()

    // Text fields are stored exactly as entered. The server no longer fills a missing Manobo title,
    // transcription or translation with a word-by-word dictionary gloss: a generated gloss is not source
    // data (final-defense revision). Use the Auto-Translate buttons in the entry form to draft a
    // translation that the administrator reviews before saving.
    const manoboTitle = body.manoboTitle || null
    const englishTitle = body.englishTitle || body.title || null
    const transcription = body.transcription || null
    const translation = body.translation || null
    const bisayaTranslation = body.bisayaTranslation || null

    // Transcription provenance: validated, and stored only when the form sends it (other callers leave it unchanged)
    const sendsProvenance = ['transcriptionSource', 'transcribedBy', 'transcribedAt', 'transcriptionNotes'].some(k => k in body)
    const prov = sendsProvenance ? parseProvenance(body, !!transcription) : null
    if (prov && 'error' in prov) return NextResponse.json({ error: prov.error }, { status: 400 })

    const existing = await prisma.literatureEntry.findUnique({ where: { id: params.id } })
    if (!existing) {
      return NextResponse.json({ error: 'Entry not found' }, { status: 404 })
    }

    const newContentHash = computeContentHash({
      title: body.title,
      transcription,
      translation,
      content: body.content,
    })

    // If text changed after verification, require review again and exclude from verified training data!
    const textHasChanged = Boolean(existing.contentHash && existing.contentHash !== newContentHash)
    const shouldInvalidateVerification = textHasChanged && existing.reviewStatus === 'VERIFIED'

    const entry = await prisma.literatureEntry.update({
      where: { id: params.id },
      data: {
        title: body.title,
        manoboTitle,
        englishTitle,
        type: body.type,
        content: body.content,
        transcription,
        translation,
        bisayaTranslation: bisayaTranslation || null,
        audioFile: body.audioFile || null,
        audioDuration: body.audioDuration ? Number(body.audioDuration) : null,
        ...(prov && 'data' in prov ? prov.data : {}),
        source: body.source,
        yearCollected: body.yearCollected ? Number(body.yearCollected) : null,
        narrator: body.narrator || null,
        singer: body.singer || null,
        communityLocation: body.communityLocation,
        province: body.province,
        municipality: body.municipality,
        barangay: body.barangay || null,
        genre: body.genre,
        themes: JSON.stringify(body.themes || []),
        culturalElements: JSON.stringify(body.culturalElements || []),
        ...(typeof body.isPinned === 'boolean' ? { isPinned: body.isPinned } : {}),
        ...(body.sourceOrder !== undefined ? { sourceOrder: body.sourceOrder ? Number(body.sourceOrder) : null } : {}),
        contentHash: newContentHash,
        reviewStatus: shouldInvalidateVerification ? 'PENDING' : existing.reviewStatus,
        verifiedContentHash: shouldInvalidateVerification ? null : existing.verifiedContentHash,
      },
    })

    // Delete old classifications and create a new suggested classification using real ML with rule fallback
    await prisma.classification.deleteMany({ where: { entryId: params.id } })
    // Same decision as the Classification page (rule score, ML score, final score and abstention);
    // the full score card is stored so the Review Queue can show how the result was reached.
    const mlResult = await predictWithML(entry)

    await prisma.classification.create({
      data: {
        entryId: entry.id,
        classifiedGenre: mlResult.predictedGenre,
        classifiedThemes: JSON.stringify(mlResult.themes),
        confidenceScore: mlResult.confidence,
        rulesApplied: JSON.stringify(mlResult.rulesApplied),
        predictionSource: mlResult.predictionSource,
        modelVersion: mlResult.modelVersion,
        probabilities: JSON.stringify(mlResult.probabilities),
        scoreCard: serializeScoreCard(mlResult.scoreCard),
      },
    })

    revalidateEntryPages(entry.id)
    await recordAudit({
      action: 'UPDATE', entityType: 'LiteratureEntry', entityId: entry.id,
      summary: `Updated entry "${entry.title}"${shouldInvalidateVerification ? ' — text changed after verification, returned to PENDING review' : ''}`,
      before: existing, after: entry,
    })
    await scanEntryForVocabulary(entry.id)

    return NextResponse.json({
      entry: {
        ...entry,
        themes: JSON.parse(entry.themes),
        culturalElements: JSON.parse(entry.culturalElements),
        verificationInvalidated: shouldInvalidateVerification,
      },
    })
  } catch (error) {
    console.error('PUT /api/entries/[id] error:', error)
    return NextResponse.json({ error: 'Failed to update entry' }, { status: 500 })
  }
}

// DELETE /api/entries/[id]
export async function DELETE(
  request: NextRequest,
  { params }: { params: { id: string } }
) {
  try {
    const existing = await prisma.literatureEntry.findUnique({ where: { id: params.id } })
    await prisma.literatureEntry.delete({ where: { id: params.id } })
    revalidateEntryPages(params.id)
    await recordAudit({ action: 'DELETE', entityType: 'LiteratureEntry', entityId: params.id, summary: `Deleted entry "${existing?.title ?? params.id}"`, before: existing })
    return NextResponse.json({ success: true })
  } catch (error) {
    console.error('DELETE /api/entries/[id] error:', error)
    return NextResponse.json({ error: 'Failed to delete entry' }, { status: 500 })
  }
}
