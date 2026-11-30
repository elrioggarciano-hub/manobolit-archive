import { NextRequest, NextResponse } from 'next/server'
import { revalidatePath, revalidateTag } from 'next/cache'
import { prisma } from '@/lib/database/prisma'
import { classifyEntry } from '@/lib/classification'
import { ensureActiveModels } from '@/lib/classification/retrain'
import { predictWithML } from '@/lib/classification/mlClient'
import { computeContentHash } from '@/lib/classification/contentHash'
import { translateText } from '@/lib/translation'
import { getLexicon } from '@/lib/translation/lexiconStore'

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

    let manoboTitle = body.manoboTitle || null
    let englishTitle = body.englishTitle || body.title || null
    let transcription = body.transcription || null
    let translation = body.translation || null
    const lex = await getLexicon()

    if (!manoboTitle && (body.title || englishTitle)) {
      const res = translateText(body.title || englishTitle, 'en', 'msm', lex)
      manoboTitle = res.translatedText
    }

    if (!transcription && (body.content || translation)) {
      const res = translateText(body.content || translation, 'en', 'msm', lex)
      transcription = res.translatedText
    }

    if (!translation && transcription) {
      const res = translateText(transcription, 'msm', 'en', lex)
      translation = res.translatedText
    }

    let bisayaTranslation = body.bisayaTranslation || null

    if (!bisayaTranslation && transcription) {
      const res = translateText(transcription, 'msm', 'ceb', lex)
      bisayaTranslation = res.translatedText
    } else if (!bisayaTranslation && (body.content || translation)) {
      const res = translateText(body.content || translation, 'en', 'ceb', lex)
      bisayaTranslation = res.translatedText
    }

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
    const mlResult = await predictWithML(entry)
    // Themes are predicted by the learned k-NN memory over human-verified entries (not keyword rules)
    const ruleFallback = classifyEntry(entry, '', 'ALL', 'HYBRID_ENSEMBLE', await ensureActiveModels())

    await prisma.classification.create({
      data: {
        entryId: entry.id,
        classifiedGenre: mlResult.predictedGenre,
        classifiedThemes: JSON.stringify(ruleFallback.themes.map(t => t.value)),
        confidenceScore: mlResult.confidence,
        rulesApplied: JSON.stringify(ruleFallback.rulesApplied),
        predictionSource: mlResult.predictionSource,
        modelVersion: mlResult.modelVersion,
        probabilities: JSON.stringify(mlResult.probabilities),
      },
    })

    revalidateEntryPages(entry.id)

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
    await prisma.literatureEntry.delete({ where: { id: params.id } })
    revalidateEntryPages(params.id)
    return NextResponse.json({ success: true })
  } catch (error) {
    console.error('DELETE /api/entries/[id] error:', error)
    return NextResponse.json({ error: 'Failed to delete entry' }, { status: 500 })
  }
}
