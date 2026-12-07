// Unit tests for automatic vocabulary extraction, duplicate hints and the re-scan merge rule
// (lib/lexicon/vocabulary.ts) on the real seed lexicon (data/lexicon.json). No database access.
// Run: npm run test:vocabulary
//
// Test words that are NOT in the lexicon are deliberately nonsense strings (zzqx, bbrrk ...), so the
// tests never put invented Manobo vocabulary into the code or evidence.
import assert from 'assert'
import lexiconData from '../../data/lexicon.json'
import { buildLexicon, LexiconRow } from '../../lib/translation/lexicon'
import { extractCandidates, findPossibleDuplicates, mergeContexts, KnownForm, VocabContext } from '../../lib/lexicon/vocabulary'

const data = lexiconData as { groupOrder: string[]; entries: LexiconRow[] }
const lex = buildLexicon(data.entries, data.groupOrder, 'fallback-json')
let passed = 0
const ok = (name: string, fn: () => void) => { fn(); passed++; console.log(`  PASS ${name}`) }
const norms = (text: string) => extractCandidates(text, lex).candidates.map(c => c.normalized).sort()

console.log('Vocabulary extraction tests')
console.log(`  seed lexicon: ${lex.webonary.length} WEBONARY, ${lex.words.length} WORD, ${Object.keys(lex.dialectVariants).length} variants, ${lex.prefixes.length} prefixes, ${lex.suffixes.length} suffixes`)

ok('V1 Webonary word is known; unknown word becomes a candidate (never a lexicon entry)', () => {
  const r = extractCandidates('wuhig zzqx', lex)
  assert.strictEqual(r.totalWords, 2)
  assert.strictEqual(r.knownWords, 1)
  assert.deepStrictEqual(r.candidates.map(c => c.normalized), ['zzqx'])
})

ok('V2 archive WORD entry (not in Webonary) is known', () => {
  const wordOnly = lex.words.map(w => w.manobo.toLowerCase()).find(m => !m.includes(' ') && !lex.webonary.some(e => e.manobo.toLowerCase() === m || e.root.toLowerCase() === m))
  assert.ok(wordOnly, 'seed lexicon has a WORD-only form')
  assert.deepStrictEqual(norms(`${wordOnly} zzqx`), ['zzqx'])
})

ok('V3 dialect variant and affix + listed root are known', () => {
  const variant = Object.keys(lex.dialectVariants)[0]
  const prefix = lex.prefixes.find(p => p.length >= 2)!
  const root = lex.webonary.find(e => e.root.length >= 4)!.root.toLowerCase()
  assert.deepStrictEqual(norms(`${variant} ${prefix}${root}`), [])
})

ok('V4 counts repeated words once per form; accents and case folded', () => {
  const r = extractCandidates('Zzqx zzqx ZZQX zzqx́. bbrrk', lex)
  const byNorm = Object.fromEntries(r.candidates.map(c => [c.normalized, c.count]))
  assert.deepStrictEqual(byNorm, { zzqx: 4, bbrrk: 1 })
  assert.strictEqual(r.totalWords, 5)
})

ok('V5 riddle answers, digits and single letters are not candidates', () => {
  assert.deepStrictEqual(norms('zzqx a 1990 b2\nAnswer: bbrrk\nTubag: ggllm'), ['zzqx'])
})

ok('V6 context line is kept for the reviewer', () => {
  const c = extractCandidates('wuhig zzqx bubungan.\nanother line', lex).candidates[0]
  assert.strictEqual(c.line, 'wuhig zzqx bubungan.')
})

console.log('Duplicate / variant hint tests')
// Synthetic forms (x-prefixed), not Manobo words
const forms: KnownForm[] = [
  { form: 'xalatu', lexiconId: 'L1' },
  { form: 'xantog', lexiconId: 'L2' },
  { form: 'xambaru', lexiconId: 'L3' },
  { form: 'zzqx', pendingId: 'P1' },
]

ok('D1 o/u alternation and doubled letters → SPELLING_VARIANT', () => {
  const h = findPossibleDuplicates('xallato', forms, ['nig'], ['an'])
  assert.strictEqual(h[0].form, 'xalatu')
  assert.strictEqual(h[0].reason, 'SPELLING_VARIANT')
})

ok('D2 known prefix/suffix + form → AFFIXED_FORM', () => {
  assert.strictEqual(findPossibleDuplicates('nigxantog', forms, ['nig'], ['an'])[0].reason, 'AFFIXED_FORM')
  assert.strictEqual(findPossibleDuplicates('xantogan', forms, ['nig'], ['an'])[0].reason, 'AFFIXED_FORM')
})

ok('D3 Levenshtein ≥ 0.8 → SIMILAR_SPELLING; dissimilar → no hint', () => {
  const h = findPossibleDuplicates('xambaro', forms.filter(f => f.form !== 'xambaru'), [], [])
  assert.deepStrictEqual(h, [])
  const h2 = findPossibleDuplicates('xambiru', forms, [], [])
  assert.strictEqual(h2[0].form, 'xambaru')
  assert.strictEqual(h2[0].reason, 'SIMILAR_SPELLING')
  assert.deepStrictEqual(findPossibleDuplicates('mmmppq', forms, [], []), [])
})

ok('D4 identical form is not its own duplicate; hints point at pending items too', () => {
  assert.deepStrictEqual(findPossibleDuplicates('zzqx', forms, [], []), [])
  const h = findPossibleDuplicates('zzqxx', forms, [], [])
  assert.strictEqual(h[0].pendingId, 'P1')
})

ok('D5 hints only — the input form list is not modified (no auto-merge)', () => {
  const before = JSON.stringify(forms)
  findPossibleDuplicates('xalato', forms, ['nig'], ['an'])
  assert.strictEqual(JSON.stringify(forms), before)
})

console.log('Re-scan merge tests')
const ctx = (sourceId: string, count: number): VocabContext => ({ sourceType: 'ENTRY', sourceId, sourceTitle: sourceId, line: '...', count })

ok('M1 re-scanning the same source twice does not double count', () => {
  const first = mergeContexts([], new Set(['ENTRY:e1']), [ctx('e1', 3)])
  const second = mergeContexts(first.contexts, new Set(['ENTRY:e1']), [ctx('e1', 3)])
  assert.strictEqual(first.occurrences, 3)
  assert.strictEqual(second.occurrences, 3)
  assert.strictEqual(second.contexts.length, 1)
})

ok('M2 other sources are kept; an edited source replaces its own count', () => {
  const prev = [ctx('e1', 3), ctx('e2', 2)]
  const r = mergeContexts(prev, new Set(['ENTRY:e1']), [ctx('e1', 1)])
  assert.strictEqual(r.occurrences, 3)
  assert.deepStrictEqual(r.contexts.map(c => c.sourceId).sort(), ['e1', 'e2'])
})

ok('M3 word removed from a re-scanned source → that context is dropped', () => {
  const r = mergeContexts([ctx('e1', 3), ctx('e2', 2)], new Set(['ENTRY:e1']), [])
  assert.strictEqual(r.occurrences, 2)
  assert.deepStrictEqual(r.contexts.map(c => c.sourceId), ['e2'])
})

console.log(`\n${passed} tests passed`)
