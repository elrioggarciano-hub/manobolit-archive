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
function revalidateEntryPages(entryId?: string) {
  revalidateTag('entries')
  if (entryId) revalidatePath(`/archive/${entryId}`)
}

// GET /api/entries — list all entries with optional filters
export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url)
    const genre = searchParams.get('genre')
    const type = searchParams.get('type')
    const keyword = searchParams.get('keyword')
    const theme = searchParams.get('theme')

    const entries = await prisma.literatureEntry.findMany({
      where: {
        ...(genre ? { genre } : {}),
        ...(type ? { type } : {}),
        ...(keyword
          ? {
              OR: [
                { title: { contains: keyword } },
                { content: { contains: keyword } },
                { manoboTitle: { contains: keyword } },
                { englishTitle: { contains: keyword } },
                { narrator: { contains: keyword } },
                { communityLocation: { contains: keyword } },
              ],
            }
          : {}),
        ...(theme
          ? {
              themes: { contains: theme },
            }
          : {}),
      },
      orderBy: { createdAt: 'desc' },
    })

    // Parse JSON fields
    const parsed = entries.map(e => ({
      ...e,
      themes: JSON.parse(e.themes || '[]'),
      culturalElements: JSON.parse(e.culturalElements || '[]'),
    }))

    return NextResponse.json({ entries: parsed })
  } catch (error) {
    console.error('GET /api/entries error:', error)
    return NextResponse.json({ error: 'Failed to fetch entries' }, { status: 500 })
  }
}

// POST /api/entries — create a new entry with ManoboLit Lexicon auto-translation
export async function POST(request: NextRequest) {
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

    const contentHash = computeContentHash({
      title: body.title,
      transcription,
      translation,
      content: body.content,
    })

    const entry = await prisma.literatureEntry.create({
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
        createdBy: body.createdBy || null,
        isPinned: body.isPinned === true,
        sourceOrder: body.sourceOrder ? Number(body.sourceOrder) : null,
        reviewStatus: 'PENDING',
        contentHash,
      },
    })

    // Rule-based classification combined with the Colab-trained model (or the in-app learned models)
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
    await recordAudit({ action: 'CREATE', entityType: 'LiteratureEntry', entityId: entry.id, summary: `Created entry "${entry.title}" (${entry.type}, ${entry.genre})`, after: entry })
    await scanEntryForVocabulary(entry.id)

    return NextResponse.json({
      entry: {
        ...entry,
        themes: JSON.parse(entry.themes),
        culturalElements: JSON.parse(entry.culturalElements),
      },
    }, { status: 201 })
  } catch (error) {
    console.error('POST /api/entries error:', error)
    return NextResponse.json({ error: 'Failed to create entry' }, { status: 500 })
  }
}
