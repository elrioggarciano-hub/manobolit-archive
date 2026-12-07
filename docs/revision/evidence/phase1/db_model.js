require('dotenv').config({ path: process.argv[2] })
const { Client } = require('pg')
;(async () => {
  const c = new Client({ connectionString: process.env.DIRECT_URL || process.env.DATABASE_URL, ssl: { rejectUnauthorized: false } })
  await c.connect()
  const r = await c.query(`select version, metrics, artifact from "MLModelRegistry" where status='ACTIVE'`)
  const row = r.rows[0]; const a = JSON.parse(row.artifact)
  console.log('artifact keys', Object.keys(a))
  const vocab = a.vocabulary || a.vectorizer?.vocabulary || a.tfidf?.vocabulary
  console.log('vocab size', vocab ? (Array.isArray(vocab)? vocab.length : Object.keys(vocab).length) : 'n/a', 'vocabularySize field', a.vocabularySize, 'analyzer', a.analyzer || a.vectorizer?.analyzer, 'ngram', JSON.stringify(a.ngramRange || a.vectorizer?.ngram_range))
  if (vocab) console.log('sample vocab', (Array.isArray(vocab)?vocab:Object.keys(vocab)).slice(0,15))
  console.log('threshold', a.unclassifiedThreshold, 'classes', a.classes, 'trainedSamples', a.trainedSamples)
  const m = JSON.parse(row.metrics); delete m.perClass
  console.log(JSON.stringify(m, null, 1).slice(0, 4000))
  console.log('artifact.metrics', JSON.stringify(a.metrics, null, 1).slice(0, 4000))
  await c.end()
})().catch(e => { console.error('FATAL', e.message); process.exit(1) })
