import { NextRequest, NextResponse } from 'next/server'
import { verifySessionToken, SESSION_COOKIE_NAME } from '@/lib/auth/session'
import { asrConfig, isAllowedAudioUrl, requestTranscription, AsrError, ASR_UNAVAILABLE_REASON } from '@/lib/transcription/asr'
import { recordAudit } from '@/lib/audit/auditLog'

export const dynamic = 'force-dynamic'
const isAdmin = (r: NextRequest) => verifySessionToken(r.cookies.get(SESSION_COOKIE_NAME)?.value)

// GET /api/ml/transcribe — is a speech-recognition service configured? (admin)
export async function GET(request: NextRequest) {
  if (!(await isAdmin(request))) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  const cfg = asrConfig()
  return NextResponse.json(cfg ? { configured: true, model: cfg.model } : { configured: false, reason: ASR_UNAVAILABLE_REASON })
}

// POST /api/ml/transcribe { audioUrl } — a DRAFT transcription of a recording in the archive's audio bucket (admin).
// Nothing is saved: the entry form inserts the draft only when the administrator chooses to.
export async function POST(request: NextRequest) {
  if (!(await isAdmin(request))) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  const body = await request.json().catch(() => ({}))
  const audioUrl = typeof body.audioUrl === 'string' ? body.audioUrl : ''
  if (!isAllowedAudioUrl(audioUrl)) {
    return NextResponse.json({ error: "Only recordings stored in the archive's audio bucket can be transcribed" }, { status: 400 })
  }
  try {
    const r = await requestTranscription(audioUrl)
    await recordAudit({ action: 'CREATE', entityType: 'TranscriptionDraft', summary: `Speech-recognition draft requested (${r.model})`, after: { audioUrl, model: r.model, characters: r.text.length } })
    return NextResponse.json({ draft: r.text, model: r.model, transcriptionSource: 'AUTOMATIC_DRAFT' })
  } catch (err) {
    const e = err instanceof AsrError ? err : new AsrError(String(err))
    return NextResponse.json({ error: e.message }, { status: e.status })
  }
}
