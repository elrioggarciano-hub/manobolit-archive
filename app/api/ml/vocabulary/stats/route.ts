import { NextResponse } from 'next/server'
import { lexiconStats } from '@/lib/lexicon/vocabularyStore'

export const dynamic = 'force-dynamic'

// GET /api/ml/vocabulary/stats — lexicon dashboard figures, all counted from the database (public, counts only)
export async function GET() {
  try {
    return NextResponse.json(await lexiconStats())
  } catch (error) {
    console.error('GET /api/ml/vocabulary/stats error:', error)
    return NextResponse.json({ error: 'Could not compute lexicon statistics' }, { status: 500 })
  }
}
