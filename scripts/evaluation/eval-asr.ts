// Evaluates a speech-recognition service on the archive's own recordings: every entry with a recording
// in the audio bucket and a human transcription. Reports word and character error rates (WER/CER),
// pooled over all words, and per entry. Nothing is written to the database.
//
//   npm run eval:asr -- --list                       # show the evaluation set; no ASR call
//   ASR_URL=… ASR_MODEL_NAME=… npm run eval:asr       # run against the configured service
//   … -- --out path.txt                               # where to write the report (default: evidence/phase5)
//
// Caveat to report with any result: the human transcriptions are the reference, so WER also counts
// spelling differences (e.g. o/u variation) as errors; the set is 21 recordings from two sources.
import 'dotenv/config'
import fs from 'fs'
import path from 'path'
import { prisma } from '../../lib/database/prisma'
import { asrConfig, isAllowedAudioUrl, requestTranscription } from '../../lib/transcription/asr'
import { wordErrors, charErrors, pooled, referenceText, ErrorCounts } from '../../lib/transcription/wer'
import { wordTokens } from '../../lib/text/normalize'

const args = process.argv.slice(2)
const LIST = args.includes('--list')
const outArg = args[args.indexOf('--out') + 1]
const pct = (x: number | null) => (x === null ? '—' : `${(x * 100).toFixed(1)}%`)

async function main() {
  const entries = await prisma.literatureEntry.findMany({
    where: { audioFile: { not: null }, transcription: { not: null } },
    orderBy: [{ type: 'asc' }, { title: 'asc' }],
    select: { id: true, title: true, type: true, source: true, audioFile: true, audioDuration: true, transcription: true, transcriptionSource: true },
  })
  const set = entries.filter(e => e.audioFile && isAllowedAudioUrl(e.audioFile) && referenceText(e.transcription || '').trim())
  const lines: string[] = []
  const log = (s = '') => { lines.push(s); console.log(s) }
  log(`# ASR evaluation set: ${set.length} recordings with a human transcription (of ${entries.length} entries with audio)`)
  log(`# Reference = the entry's transcription with editorial "Answer: …" removed; transcription provenance: ${JSON.stringify(set.reduce((m: Record<string, number>, e) => { const k = e.transcriptionSource || 'NOT_RECORDED'; m[k] = (m[k] || 0) + 1; return m }, {}))}`)
  for (const e of set) log(`  ${e.type.padEnd(15)} ${e.title.slice(0, 48).padEnd(48)} ${String(wordTokens(referenceText(e.transcription!)).length).padStart(4)} words  ${e.audioDuration ? e.audioDuration + ' s' : 'duration not recorded'}`)
  if (LIST) return

  const cfg = asrConfig()
  if (!cfg) { console.error('\nASR_URL is not set: nothing to evaluate. Use --list to see the evaluation set.'); process.exitCode = 2; return }
  log(`\n# Service: ${cfg.url}  model: ${cfg.model}  run: ${new Date().toISOString()}`)
  const rows: { title: string; type: string; w: ErrorCounts; c: ErrorCounts; hyp: string }[] = []
  for (const e of set) {
    try {
      const r = await requestTranscription(e.audioFile!)
      rows.push({ title: e.title, type: e.type, w: wordErrors(e.transcription!, r.text), c: charErrors(e.transcription!, r.text), hyp: r.text })
    } catch (err: any) {
      log(`  FAILED ${e.title}: ${err?.message || err}`)
    }
  }
  const W = pooled(rows.map(r => r.w)), C = pooled(rows.map(r => r.c))
  log(`\n# Pooled over ${rows.length} recordings: WER ${pct(W.rate)} (S ${W.substitutions}, D ${W.deletions}, I ${W.insertions}, ${W.reference} reference words)  CER ${pct(C.rate)}`)
  for (const type of Array.from(new Set(rows.map(r => r.type)))) {
    const sub = rows.filter(r => r.type === type)
    log(`#   ${type}: WER ${pct(pooled(sub.map(r => r.w)).rate)}  CER ${pct(pooled(sub.map(r => r.c)).rate)}  (${sub.length} recordings)`)
  }
  log('\n# Per recording (WER / CER), then the recogniser output')
  for (const r of rows) log(`  ${r.title.slice(0, 48).padEnd(48)} ${pct(r.w.rate).padStart(7)} ${pct(r.c.rate).padStart(7)}  | ${r.hyp.slice(0, 120)}`)

  const out = outArg && !outArg.startsWith('--') ? outArg : path.join(__dirname, '..', '..', 'docs', 'revision', 'evidence', 'phase5', `asr-eval-${cfg.model.replace(/[^a-z0-9.-]+/gi, '_')}.txt`)
  fs.mkdirSync(path.dirname(out), { recursive: true })
  fs.writeFileSync(out, lines.join('\n') + '\n')
  console.log(`\nReport written to ${out}`)
}

main()
  .catch(e => { console.error(e); process.exitCode = 1 })
  .finally(() => prisma.$disconnect())
