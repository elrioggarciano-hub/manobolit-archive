// Unit tests for the translation pipeline (lib/translation/pipeline.ts) on the real seed lexicon
// (data/lexicon.json). Run: npm run test:translation
import assert from 'assert'
import lexiconData from '../../data/lexicon.json'
import { buildLexicon, LexiconRow, EMPTY_LEXICON } from '../../lib/translation/lexicon'
import { translateText } from '../../lib/translation/fallback'
import { normalizeToken } from '../../lib/text/normalize'
import { runTranslationPipeline, cleanPhraseSide } from '../../lib/translation/pipeline'

const data = lexiconData as { groupOrder: string[]; entries: LexiconRow[] }
const lex = buildLexicon(data.entries, data.groupOrder, 'fallback-json')
const phrases = data.entries.filter(e => e.kind === 'PHRASE')
let passed = 0
const ok = (name: string, fn: () => void) => { fn(); passed++; console.log(`  PASS ${name}`) }

console.log('Translation pipeline tests')

ok('T1 exact verified phrase → VERIFIED_PHRASE, coverage 100%', () => {
  const p = phrases[0]
  const r = translateText(p.manobo, 'msm', 'en', lex)
  assert.strictEqual(r.translatedText.toLowerCase(), p.english!.toLowerCase())
  assert.strictEqual(r.coverage!.exactPhraseMatch, true)
  assert.strictEqual(r.coverage!.quality.level, 'VERIFIED_PHRASE')
  assert.strictEqual(r.coverage!.coverage, 1)
  assert.strictEqual(r.coverage!.phraseWords, r.coverage!.totalWords)
})

ok('T2 phrase + unknown word → phrase counted once, unknown word listed', () => {
  const p = phrases[0]
  const r = translateText(`${p.manobo} zzqx`, 'msm', 'en', lex)
  const c = r.coverage!
  assert.strictEqual(c.totalWords, p.manobo.split(/\s+/).length + 1)
  assert.strictEqual(c.phraseWords, c.totalWords - 1)
  assert.strictEqual(c.matchedPhraseCount, 1)
  assert.deepStrictEqual(c.untranslatedList.map(u => u.normalized), ['zzqx'])
  assert.strictEqual(c.exactPhraseMatch, false)
  assert.ok(r.translatedText.toLowerCase().startsWith(p.english!.toLowerCase()))
})

ok('T3 known single words → LEXICON hits, coverage 100% but not a verified phrase', () => {
  const r = translateText('wuhig bubungan', 'msm', 'en', lex)
  assert.strictEqual(r.coverage!.lexiconWords + r.coverage!.morphologyWords, 2)
  assert.strictEqual(r.coverage!.exactPhraseMatch, false)
  assert.strictEqual(r.coverage!.quality.level, 'HIGH_COVERAGE')
  assert.match(r.coverage!.quality.note, /not checked for grammar/)
})

ok('T4 unknown words only → coverage 0, quality NONE, all listed', () => {
  const r = translateText('qwrt plmk', 'msm', 'en', lex)
  assert.strictEqual(r.coverage!.coverage, 0)
  assert.strictEqual(r.coverage!.quality.level, 'NONE')
  assert.strictEqual(r.coverage!.untranslatedWords, 2)
})

ok('T5 invariant on every phrase in every direction: translated + untranslated = total, coverage ≤ 1', () => {
  const langs = [['msm', 'en'], ['msm', 'ceb'], ['en', 'msm'], ['ceb', 'msm'], ['en', 'ceb']] as const
  const field = { msm: 'manobo', en: 'english', ceb: 'bisaya' } as const
  for (const p of phrases) for (const [s, t] of langs) {
    const src = (p as any)[field[s]] as string
    if (!src) continue
    for (const text of [src, `${src} ${src}`, `kanak ${src}. wuhig!`]) {
      const c = translateText(text, s, t, lex).coverage!
      assert.strictEqual(c.translatedWords + c.untranslatedWords, c.totalWords, `${s}->${t}: ${text}`)
      assert.ok(c.coverage <= 1)
    }
  }
})

ok('T6 multiple sentences keep punctuation; repeated phrase matched twice', () => {
  const p = phrases[0]
  const r = translateText(`${p.manobo}. ${p.manobo}!`, 'msm', 'en', lex)
  assert.strictEqual(r.coverage!.matchedPhraseCount, 2)
  assert.ok(r.translatedText.includes('.') && r.translatedText.endsWith('!'))
})

ok('T7 normalisation folds stress marks and case (Kapoít → kapoit)', () => {
  assert.strictEqual(normalizeToken('Kapoít,'), 'kapoit')
  assert.strictEqual(normalizeToken('“Wuhig”'), 'wuhig')
})

ok('T8 a stored riddle answer ("Answer: …") is not output, and the English side still matches typed input', () => {
  const phrases = [{ source: 'xtest maputi xtest', target: 'xtest is white xtest. Answer: Xanswer (Thing)', corpus: 'BIBLE_CORPUS' as const }]
  const fwd = runTranslationPipeline('xtest maputi xtest', { phrases, lookupWord: () => null })
  assert.strictEqual(fwd.translatedText, 'xtest is white xtest.')
  assert.ok(!/answer/i.test(fwd.translatedText))
  const back = runTranslationPipeline('xtest is white xtest', { phrases: phrases.map(p => ({ ...p, source: p.target, target: p.source })), lookupWord: () => null })
  assert.strictEqual(back.coverage.matchedPhraseCount, 1)
  assert.strictEqual(cleanPhraseSide('Tubag: x'), '')
})

ok('L1 each buildLexicon has its own lists (no rows carried over from an earlier build)', () => {
  const count = (k: string) => data.entries.filter(e => e.kind === k).length
  const again = buildLexicon(data.entries, data.groupOrder, 'database') // second build, as after a cache refresh
  for (const l of [lex, again]) {
    assert.strictEqual(l.words.length, count('WORD'))
    assert.strictEqual(l.webonary.length, count('WEBONARY'))
    assert.strictEqual(l.phrases.length, count('PHRASE'))
    assert.strictEqual(l.prefixes.length, count('PREFIX'))
    assert.strictEqual(l.suffixes.length, count('SUFFIX'))
  }
  assert.notStrictEqual(lex.words, again.words)
  assert.strictEqual(EMPTY_LEXICON.words.length + EMPTY_LEXICON.webonary.length + EMPTY_LEXICON.phrases.length, 0)
})

console.log(`${passed} translation tests passed`)

// ---- Regression evidence: previous implementation vs pipeline on the same inputs ----
// eslint-disable-next-line @typescript-eslint/no-var-requires
const legacy = (() => { try { return require('../../lib/translation/_legacyFallback.eval').translateText } catch { return null } })()
if (legacy) {
  console.log('\nLegacy vs pipeline (msm→ceb and msm→en, each phrase followed by one archive word):')
  let over = 0, n = 0
  for (const p of phrases) for (const t of ['en', 'ceb'] as const) {
    const text = `${p.manobo} wuhig`
    const total = text.split(/\s+/).length
    const old = legacy(text, 'msm', t, lex)
    const neu = translateText(text, 'msm', t, lex)
    n++
    if (old.matchedWordsCount > total || old.matchedWordsCount !== neu.coverage!.translatedWords) {
      over++
      console.log(`  ${t} "${text.slice(0, 45)}…" total=${total} legacyMatched=${old.matchedWordsCount} pipelineTranslated=${neu.coverage!.translatedWords}`)
    }
  }
  console.log(`  ${over} of ${n} inputs counted differently by the legacy code`)
}
