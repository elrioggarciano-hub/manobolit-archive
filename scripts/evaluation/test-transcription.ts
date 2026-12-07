// Unit tests for Phase 5 (no database, no network): WER/CER, ASR adapter, transcription provenance.
// Run: npm run test:transcription
import assert from 'assert'
import { wordErrors, charErrors, pooled, alignErrors } from '../../lib/transcription/wer'
import { isAllowedAudioUrl, requestTranscription, AsrError } from '../../lib/transcription/asr'
import { parseProvenance, verificationBlockedReason } from '../../lib/transcription/provenance'

let passed = 0
const ok = async (name: string, fn: () => void | Promise<void>) => { await fn(); passed++; console.log(`  PASS ${name}`) }
const SB = 'https://abc.supabase.co'

async function main() {
  console.log('Error rates')
  await ok('W1 substitution + deletion: ref "a b c d", hyp "a x c" → S1 D1, WER 2/4', () => {
    const e = alignErrors('a b c d'.split(' '), 'a x c'.split(' '))
    assert.deepStrictEqual([e.substitutions, e.deletions, e.insertions, e.reference, e.rate], [1, 1, 0, 4, 0.5])
  })
  await ok('W2 insertion: ref "a b", hyp "a b c" → I1, WER 1/2; empty reference → rate null', () => {
    const e = alignErrors(['a', 'b'], ['a', 'b', 'c'])
    assert.deepStrictEqual([e.insertions, e.rate], [1, 0.5])
    assert.strictEqual(alignErrors([], ['a']).rate, null)
  })
  await ok('W3 same normalisation as the system: stress marks, case and punctuation do not count', () => {
    assert.strictEqual(wordErrors('Kapoít, Wuhig!', 'kapoit wuhig').rate, 0)
  })
  await ok('W4 editorial riddle answer is not part of the reference', () => {
    const e = wordErrors('Inggad pusilon, buhi gihapon. Answer: Anino (Shadow)', 'inggad pusilon buhi gihapon')
    assert.deepStrictEqual([e.reference, e.rate], [4, 0])
  })
  await ok('W5 pooled WER = total errors ÷ total reference words (not the mean of per-item rates)', () => {
    const p = pooled([wordErrors('a', 'b'), wordErrors('a b c d e f g h i', 'a b c d e f g h i')])
    assert.strictEqual(p.rate, 1 / 10) // the mean of per-item rates would be 0.5
  })
  await ok('W6 CER counts characters: "wuhig" vs "wohig" = 1/5', () => {
    assert.strictEqual(charErrors('wuhig', 'wohig').rate, 0.2)
    assert.strictEqual(wordErrors('wuhig', 'wohig').rate, 1)
  })

  console.log('ASR adapter')
  await ok('A1 only https recordings in this project\'s audio bucket are accepted', () => {
    assert.ok(isAllowedAudioUrl(`${SB}/storage/v1/object/public/audio/1795-x.mp3`, SB))
    for (const bad of [
      `http://abc.supabase.co/storage/v1/object/public/audio/x.mp3`,
      `https://evil.example/storage/v1/object/public/audio/x.mp3`,
      `${SB}/storage/v1/object/public/other/x.mp3`,
      `${SB}/storage/v1/object/public/audio/../secret`,
      'not a url',
    ]) assert.ok(!isAllowedAudioUrl(bad, SB), bad)
  })
  await ok('A2 without ASR_URL the adapter refuses with 501 and says why', async () => {
    delete process.env.ASR_URL
    await assert.rejects(requestTranscription('x'), (e: any) => e instanceof AsrError && e.status === 501 && /language identification only/.test(e.message))
  })
  await ok('A3 with a service: text and model returned; error status and missing text are reported', async () => {
    process.env.ASR_URL = 'http://asr.test/'
    process.env.ASR_MODEL_NAME = 'test-model'
    const seen: any[] = []
    const fake = (body: any, status = 200) => (async (url: any, init: any) => { seen.push([url, JSON.parse(init.body)]); return { ok: status === 200, status, json: async () => body } as any }) as typeof fetch
    assert.deepStrictEqual(await requestTranscription('u', { fetchImpl: fake({ text: ' xdraft ' }) }), { text: 'xdraft', model: 'test-model' })
    assert.deepStrictEqual(seen[0], ['http://asr.test/transcribe', { audioUrl: 'u', language: 'msm' }])
    await assert.rejects(requestTranscription('u', { fetchImpl: fake({}, 500) }), (e: any) => e.status === 502 && /500/.test(e.message))
    await assert.rejects(requestTranscription('u', { fetchImpl: fake({ nope: 1 }) }), /no text/)
    delete process.env.ASR_URL
  })

  console.log('Provenance')
  await ok('P1 validation: unknown source, missing name, source without text', () => {
    assert.ok('error' in parseProvenance({ transcriptionSource: 'GUESSED' }, true))
    assert.ok('error' in parseProvenance({ transcriptionSource: 'MANUAL_FROM_RECORDING' }, true))
    assert.ok('error' in parseProvenance({ transcriptionSource: 'AUTOMATIC_REVIEWED', transcribedBy: '  ' }, true))
    assert.ok('error' in parseProvenance({ transcriptionSource: 'SOURCE_DOCUMENT' }, false))
    assert.ok('error' in parseProvenance({ transcribedAt: 'yesterday' }, true))
  })
  await ok('P2 valid input is stored; empty fields mean "not recorded"', () => {
    const r = parseProvenance({ transcriptionSource: 'MANUAL_FROM_RECORDING', transcribedBy: ' A. Reviewer ', transcribedAt: '2026-12-04', transcriptionNotes: '' }, true)
    assert.ok('data' in r)
    assert.deepStrictEqual({ ...r.data, transcribedAt: r.data.transcribedAt?.toISOString().slice(0, 10) }, { transcriptionSource: 'MANUAL_FROM_RECORDING', transcribedBy: 'A. Reviewer', transcribedAt: '2026-12-04', transcriptionNotes: null })
    const e = parseProvenance({ transcriptionSource: '', transcribedBy: '', transcribedAt: '', transcriptionNotes: '' }, false)
    assert.ok('data' in e && Object.values(e.data).every(v => v === null))
  })
  await ok('P3 an unreviewed machine draft blocks verification; other sources do not', () => {
    assert.ok(verificationBlockedReason({ transcriptionSource: 'AUTOMATIC_DRAFT' }))
    for (const s of [null, 'SOURCE_DOCUMENT', 'MANUAL_FROM_RECORDING', 'AUTOMATIC_REVIEWED']) assert.strictEqual(verificationBlockedReason({ transcriptionSource: s }), null)
  })

  console.log(`\n${passed} tests passed`)
}
main().catch(e => { console.error('FAIL', e); process.exitCode = 1 })
