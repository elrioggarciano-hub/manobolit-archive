import { NextRequest, NextResponse } from 'next/server'
import { verifySessionToken, SESSION_COOKIE_NAME } from '@/lib/auth/session'
import { approvePending, rejectPending, updatePending, VocabularyError } from '@/lib/lexicon/vocabularyStore'

export const dynamic = 'force-dynamic'

// PATCH /api/ml/vocabulary/:id  { action: 'APPROVE' | 'REJECT' | 'UPDATE', ... } (admin)
export async function PATCH(request: NextRequest, { params }: { params: { id: string } }) {
  if (!(await verifySessionToken(request.cookies.get(SESSION_COOKIE_NAME)?.value))) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }
  try {
    const body = await request.json()
    if (body.action === 'APPROVE') {
      const row = await approvePending(params.id, {
        manobo: body.manobo, english: body.english, bisaya: body.bisaya, definition: body.definition,
        partOfSpeech: body.partOfSpeech, dialect: body.dialect, exampleSentence: body.exampleSentence,
        notes: body.notes, allowExistingForm: body.allowExistingForm === true,
      })
      return NextResponse.json({ lexiconEntry: row })
    }
    if (body.action === 'REJECT') return NextResponse.json({ item: await rejectPending(params.id, body.notes ?? null) })
    if (body.action === 'UPDATE') {
      const allowed = ['word', 'proposedEnglish', 'proposedBisaya', 'proposedDefinition', 'proposedPos', 'proposedDialect', 'reviewNotes']
      const data = Object.fromEntries(Object.entries(body).filter(([k]) => allowed.includes(k))) as any
      return NextResponse.json({ item: await updatePending(params.id, data) })
    }
    return NextResponse.json({ error: 'Unknown action' }, { status: 400 })
  } catch (error: any) {
    if (error instanceof VocabularyError) return NextResponse.json({ error: error.message, details: error.details }, { status: error.status })
    console.error('PATCH /api/ml/vocabulary/[id] error:', error)
    return NextResponse.json({ error: 'Failed to update the pending word' }, { status: 500 })
  }
}
