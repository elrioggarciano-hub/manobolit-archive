// Unit tests for the Phase 3 decision components (no database):
//   score card (lib/classification/decision.ts), (w, τ) selection (lib/evaluation/nestedCv.ts),
//   metrics (lib/evaluation/metrics.ts), location priority (lib/classification/location.ts),
//   term highlighting (lib/classification/highlight.ts).
// Run: npm run test:decision
import assert from 'assert'
import { buildScoreCard, DecisionConfig } from '../../lib/classification/decision'
import { selectWeightAndThreshold, blend, decide } from '../../lib/evaluation/nestedCv'
import { computeMetrics } from '../../lib/evaluation/metrics'
import { resolveLocation, LOCATION_NOT_IDENTIFIED } from '../../lib/classification/location'
import { locateTerms, segment } from '../../lib/classification/highlight'
import { FALLBACK_GAZETTEER } from '../../lib/geo'

let passed = 0
const ok = (name: string, fn: () => void) => { fn(); passed++; console.log(`  PASS ${name}`) }
const close = (a: number, b: number, eps = 1e-3) => assert.ok(Math.abs(a - b) <= eps, `${a} ≠ ${b}`)

const cfg = (over: Partial<DecisionConfig> = {}): DecisionConfig => ({ ruleWeight: 0.5, threshold: 0.35, rulesProfile: 'framework-only', minWords: 3, source: 'FIXED_A_PRIORI', note: 'test', ...over })
const words = 'one two three four five'

console.log('Score card')
ok('S1 final = w·rule + (1−w)·ML for every genre; rows sorted; contributions add up', () => {
  const c = buildScoreCard({
    ruleScores: [{ genre: 'A', confidence: 0.8 }, { genre: 'B', confidence: 0.2 }],
    mlScores: [{ genre: 'A', probability: 0.3 }, { genre: 'B', probability: 0.7 }],
    ruleFired: true, text: words, mlSource: 'TRAINED_MODEL', config: cfg({ ruleWeight: 0.2, threshold: 0 }),
  })
  close(c.rows.find(r => r.genre === 'A')!.final, 0.2 * 0.8 + 0.8 * 0.3)
  close(c.rows.find(r => r.genre === 'B')!.final, 0.2 * 0.2 + 0.8 * 0.7)
  assert.strictEqual(c.rows[0].genre, 'B')
  c.rows.forEach(r => close(r.ruleContribution + r.mlContribution, r.final))
  assert.strictEqual(c.decision, 'B')
  assert.deepStrictEqual(c.flags, ['RULES_AND_ML_DISAGREE'])
  close(c.margin, 0.6 - 0.4)
})
ok('S2 top below τ → UNCLASSIFIED with reason BELOW_THRESHOLD', () => {
  const c = buildScoreCard({ ruleScores: [{ genre: 'A', confidence: 0.25 }, { genre: 'B', confidence: 0.25 }], mlScores: [{ genre: 'A', probability: 0.3 }, { genre: 'B', probability: 0.29 }], ruleFired: false, text: words, mlSource: 'TRAINED_MODEL', config: cfg() })
  assert.strictEqual(c.decision, 'UNCLASSIFIED')
  assert.deepStrictEqual(c.abstentionReasons, ['BELOW_THRESHOLD'])
  assert.ok(c.flags.includes('NO_RULE_EVIDENCE'))
})
ok('S3 fewer words than minWords → TOO_LITTLE_TEXT even with a high score', () => {
  const c = buildScoreCard({ ruleScores: [{ genre: 'A', confidence: 1 }], mlScores: [{ genre: 'A', probability: 1 }], ruleFired: true, text: 'one two', mlSource: 'TRAINED_MODEL', config: cfg() })
  assert.strictEqual(c.decision, 'UNCLASSIFIED')
  assert.deepStrictEqual(c.abstentionReasons, ['TOO_LITTLE_TEXT'])
  assert.strictEqual(c.wordCount, 2)
})
ok('S4 τ = 0 never abstains on score; formula states the weights', () => {
  const c = buildScoreCard({ ruleScores: [], mlScores: [{ genre: 'A', probability: 0.26 }, { genre: 'B', probability: 0.25 }], ruleFired: true, text: words, mlSource: 'IN_APP_ENSEMBLE', config: cfg({ ruleWeight: 0.2, threshold: 0 }) })
  assert.strictEqual(c.decision, 'A')
  assert.ok(c.formula.includes('0.2 × rule score + 0.8 × ML score'))
  assert.ok(c.flags.includes('IN_APP_ENSEMBLE'))
})
ok('S5 no genre rule matched → rule weight 0, the ML score decides with the same τ; stated in the formula', () => {
  const even = [{ genre: 'A', confidence: 0.5 }, { genre: 'B', confidence: 0.5 }]
  const c = buildScoreCard({ ruleScores: even, mlScores: [{ genre: 'A', probability: 0.4 }, { genre: 'B', probability: 0.6 }], ruleFired: false, text: words, mlSource: 'TRAINED_MODEL', config: cfg() })
  assert.deepStrictEqual(c.weights, { rule: 0, ml: 1 })
  assert.strictEqual(c.decision, 'B')
  close(c.top!.final, 0.6)
  assert.strictEqual(c.top!.ruleContribution, 0)
  assert.ok(c.formula.includes('no genre rule matched'))
  // the same input with a matching rule keeps the configured weight
  const f = buildScoreCard({ ruleScores: even, mlScores: [{ genre: 'A', probability: 0.4 }, { genre: 'B', probability: 0.6 }], ruleFired: true, text: words, mlSource: 'TRAINED_MODEL', config: cfg() })
  assert.strictEqual(f.weights.rule, cfg().ruleWeight)
  // evaluation code applies the same rule
  blend([0.5, 0.5], [0.4, 0.6], 0.5, false).forEach((v, i) => close(v, [0.4, 0.6][i], 1e-9))
})

console.log('(w, τ) selection')
// 4 entries, 2 classes. Rules are right on entries 0–1, ML on entries 2–3.
const classes = ['A', 'B']
const y = ['A', 'B', 'A', 'B']
const rule = [[1, 0], [0, 1], [0, 1], [1, 0]]
const ml = [[0.4, 0.6], [0.6, 0.4], [0.9, 0.1], [0.1, 0.9]]
ok('N1 blend/decide arithmetic', () => {
  blend([1, 0], [0.4, 0.6], 0.25).forEach((v, i) => close(v, [0.55, 0.45][i], 1e-9))
  assert.deepStrictEqual(decide([0.55, 0.45], classes, 0.6), { label: 'UNCLASSIFIED', top: 0.55 })
  assert.deepStrictEqual(decide([0.55, 0.45], classes, 0.5), { label: 'A', top: 0.55 })
})
ok('N2 w maximises macro-F1; among ties the one closest to 0.5 wins', () => {
  // at w = 0.3: entry0 0.3+0.28=0.58 vs 0.42 → A ✓; entry1 ✓; entry2 0.63 vs 0.37 → A ✓; entry3 ✓ → all correct
  const s = selectWeightAndThreshold(y, rule, ml, classes)
  assert.strictEqual(s.innerMacroF1, 1)
  // every w in (0.17, 0.44) is perfect; the grid point closest to 0.5 is 0.4
  assert.strictEqual(s.weight, 0.4)
})
ok('N3 τ minimises (errors + c·abstentions)/n; ties → smaller τ', () => {
  const s = selectWeightAndThreshold(y, rule, ml, classes)
  assert.strictEqual(s.threshold, 0) // all correct → abstaining only adds cost
  assert.strictEqual(s.innerRisk, 0)
  // a confidently wrong entry and an unsure wrong entry: abstaining on the unsure one pays off
  const y2 = ['A', 'A', 'A', 'B']
  const s2 = selectWeightAndThreshold(y2, [[0, 0], [0, 0], [0, 0], [0, 0]], [[0.9, 0.1], [0.8, 0.2], [0.55, 0.45], [0.95, 0.05]], classes, { weights: [0], thresholds: [0, 0.6, 0.85], abstainCost: 0.5 })
  // τ=0: 1 error → 0.25; τ=0.6: abstain entry2 (correct!) → (1 + 0.5)/4; τ=0.85: abstain 1,2 → (1+1)/4
  assert.strictEqual(s2.threshold, 0)
  // an unsure WRONG answer: abstaining on it (cost 0.5) beats answering it wrongly (cost 1)
  const s3 = selectWeightAndThreshold(['A', 'A', 'B'], [[0, 0], [0, 0], [0, 0]], [[0.9, 0.1], [0.8, 0.2], [0.55, 0.45]], classes, { weights: [0], thresholds: [0, 0.6, 0.85], abstainCost: 0.5 })
  assert.strictEqual(s3.threshold, 0.6)
  close(s3.innerRisk, 0.5 / 3, 1e-4)
})

console.log('Metrics')
ok('M1 accuracy, macro and weighted P/R/F1, abstention counted as an error', () => {
  const m = computeMetrics(['A', 'A', 'B', 'B'], ['A', 'B', 'B', 'UNCLASSIFIED'], ['A', 'B'])
  close(m.accuracy, 0.5)
  // A: P 1/1, R 1/2, F1 0.667 ; B: P 1/2, R 1/2, F1 0.5
  close(m.perClass.A.precision, 1); close(m.perClass.A.recall, 0.5); close(m.perClass.A.f1, 0.6667)
  close(m.perClass.B.precision, 0.5); close(m.perClass.B.recall, 0.5); close(m.perClass.B.f1, 0.5)
  close(m.macroF1, (0.6667 + 0.5) / 2)
  close(m.coverage, 0.75)
  close(m.accuracyOnAnswered!, 2 / 3)
  assert.deepStrictEqual(m.confusion.columns, ['A', 'B', 'UNCLASSIFIED'])
  assert.deepStrictEqual(m.confusion.matrix, [[1, 1, 0], [0, 1, 1]])
})

console.log('Location priority (real gazetteer seed: Tudela, Santa Maria, San Andres)')
ok('L1 a place named in the text wins over recorded metadata, and says so', () => {
  const r = resolveLocation({ transcription: 'Mig uli kami diya to Santa Maria', barangay: 'Tudela', municipality: 'Trento', province: 'Agusan del Sur' }, FALLBACK_GAZETTEER)
  assert.strictEqual(r.basis, 'TEXT_MENTION')
  assert.ok(r.label.includes('Santa Maria'))
  assert.ok(r.candidates.some(c => c.basis === 'RECORDED_METADATA'))
  assert.ok(/not necessarily/.test(r.explanation))
})
ok('L2 lower-case or partial names are not place mentions ("maria", "dam")', () => {
  const r = resolveLocation({ translation: 'maria went to the dam; Maria sang', barangay: 'Tudela', municipality: 'Trento', province: 'Agusan del Sur' }, FALLBACK_GAZETTEER)
  assert.strictEqual(r.basis, 'RECORDED_METADATA')
  assert.strictEqual(r.label, 'Brgy. Tudela, Trento, Agusan del Sur')
})
ok('L3 no mention, no metadata → source citation, else "Location Not Identified"', () => {
  const r1 = resolveLocation({ transcription: 'nothing here', source: 'Field notes, Bunawan (2023)' }, FALLBACK_GAZETTEER)
  assert.strictEqual(r1.basis, 'SOURCE_DOCUMENT')
  const r2 = resolveLocation({ transcription: 'nothing here', source: 'Catipay & Curato (2024)' }, FALLBACK_GAZETTEER)
  assert.strictEqual(r2.basis, 'NOT_IDENTIFIED')
  assert.strictEqual(r2.label, LOCATION_NOT_IDENTIFIED)
})
ok('L4 a name shared by two places is ambiguous → not used', () => {
  const gz = [...FALLBACK_GAZETTEER, { barangay: 'Tudela', municipality: 'Elsewhere', province: 'Test Province', lat: 8, lng: 125 }]
  const r = resolveLocation({ transcription: 'Kanta tu Tudela' }, gz)
  assert.strictEqual(r.basis, 'NOT_IDENTIFIED')
  assert.ok(r.candidates[0].ambiguous)
})

console.log('Highlighting')
ok('H1 offsets point at the term as written; phrase beats the keyword inside it; missing terms reported', () => {
  const text = 'The Answer is near. A long river, the river runs.'
  const { highlights, unlocated } = locateTerms({ translation: text }, [
    { term: 'river', ruleId: 'G1', ruleType: 'GENRE', value: 'X', termType: 'keyword' },
    { term: 'long river', ruleId: 'G1', ruleType: 'GENRE', value: 'X', termType: 'phrase' },
    { term: 'zzqx', ruleId: 'G1', ruleType: 'GENRE', value: 'X', termType: 'keyword' },
  ])
  assert.deepStrictEqual(highlights.map(h => text.slice(h.start, h.end)), ['long river', 'river'])
  assert.deepStrictEqual(unlocated.map(u => u.term), ['zzqx'])
  const seg = segment(text, highlights)
  assert.strictEqual(seg.map(s => s.text).join(''), text)
  assert.strictEqual(seg.filter(s => s.hit).length, 2)
})
ok('H2 word boundaries: "sing" does not highlight inside "crossing"', () => {
  const { highlights } = locateTerms({ translation: 'crossing the river' }, [{ term: 'sing', ruleId: 'G7', ruleType: 'GENRE', value: 'SONG', termType: 'keyword' }])
  assert.strictEqual(highlights.length, 0)
})

console.log(`\n${passed} tests passed`)
