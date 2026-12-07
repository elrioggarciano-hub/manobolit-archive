// Optional speech-recognition (ASR) adapter. Server-side only.
//
// No ASR model for Agusan Manobo has been verified. Meta's MMS coverage table lists Agusan Manobo
// (ISO 639-3 msm) for language identification only, not for speech recognition (checked 2026-12-04,
// https://dl.fbaipublicfiles.com/mms/misc/language_coverage_mms.html). Related varieties with MMS ASR
// (e.g. Western Bukidnon Manobo mbb, Matigsalug Manobo mbt) would have to be evaluated on the
// archive's recordings first (npm run eval:asr) before any use.
//
// The adapter is therefore OFF unless ASR_URL is set. Its output is always a DRAFT
// (transcriptionSource = AUTOMATIC_DRAFT) that a person must review against the recording.
//
// Contract of the external service: POST {ASR_URL}/transcribe { audioUrl, language: 'msm' }
//   → 200 { text: string, model?: string }

export const ASR_UNAVAILABLE_REASON =
  'No speech-recognition model for Agusan Manobo is configured. Meta MMS lists Agusan Manobo (msm) for language identification only, not for transcription. Transcribe the recording manually.'

export function asrConfig(): { url: string; model: string } | null {
  const url = (process.env.ASR_URL || '').trim().replace(/\/+$/, '')
  if (!url) return null
  return { url, model: (process.env.ASR_MODEL_NAME || 'unnamed ASR model').trim() }
}

/** Only recordings stored in this project's public "audio" bucket may be sent (no arbitrary URLs). */
export function isAllowedAudioUrl(raw: string, supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL || ''): boolean {
  try {
    const u = new URL(raw)
    const base = new URL(supabaseUrl)
    return u.protocol === 'https:' && u.host === base.host && u.pathname.startsWith('/storage/v1/object/public/audio/') && !u.pathname.includes('..')
  } catch {
    return false
  }
}

export class AsrError extends Error {
  constructor(message: string, public status = 502) { super(message) }
}

export async function requestTranscription(audioUrl: string, opts: { timeoutMs?: number; fetchImpl?: typeof fetch } = {}): Promise<{ text: string; model: string }> {
  const cfg = asrConfig()
  if (!cfg) throw new AsrError(ASR_UNAVAILABLE_REASON, 501)
  const ctrl = new AbortController()
  const timer = setTimeout(() => ctrl.abort(), opts.timeoutMs ?? 120000)
  try {
    const res = await (opts.fetchImpl || fetch)(`${cfg.url}/transcribe`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ audioUrl, language: 'msm' }),
      signal: ctrl.signal,
    })
    if (!res.ok) throw new AsrError(`The speech-recognition service answered ${res.status}`)
    const data = await res.json()
    if (typeof data?.text !== 'string') throw new AsrError('The speech-recognition service returned no text')
    return { text: data.text.trim(), model: typeof data.model === 'string' && data.model ? data.model : cfg.model }
  } catch (err: any) {
    if (err instanceof AsrError) throw err
    throw new AsrError(err?.name === 'AbortError' ? 'The speech-recognition service timed out' : `The speech-recognition service could not be reached: ${err?.message || err}`)
  } finally {
    clearTimeout(timer)
  }
}
