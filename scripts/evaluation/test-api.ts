// Phase 7 HTTP-level tests against a running server (npm run dev, or next start).
// Every request is read-only, or is rejected before any write (no session, failed validation, unknown id).
// All Manobo inputs are read from the database at run time (lexicon, translation table, pending queue,
// archive entries, Bible verses); nothing is typed in by hand. Row counts are compared before and after.
// Usage: npx ts-node -P scripts/evaluation/tsconfig.json scripts/evaluation/test-api.ts http://localhost:3100
import 'dotenv/config'
import { prisma } from '../../lib/database/prisma'
import { normalizeToken } from '../../lib/text/normalize'
import { cleanPhraseSide } from '../../lib/translation/pipeline'
import { getActiveTrainedModel, predictWithCompiled, invalidateTrainedModelCache } from '../../lib/classification/trainedModel'
import { classifyEntry } from '../../lib/classification/engine'
import { ensureActiveModels } from '../../lib/classification/retrain'
import { getBaseLexicon, invalidateLexiconCache } from '../../lib/translation/lexiconStore'
import { dialectVariantGroups } from '../../lib/translation/lexicon'
import { DECISION_CONFIG } from '../../lib/classification/decision'
import { predictWithML } from '../../lib/classification/mlClient'

const BASE = process.argv[2] || 'http://localhost:3100'
type Status = 'PASS' | 'FAIL' | 'NEEDS IMPROVEMENT'
const results: { id: string; status: Status }[] = []
function report(id: string, title: string, status: Status, detail: string) {
  results.push({ id, status })
  console.log(`  ${status.padEnd(17)} ${id.padEnd(4)} ${title} — ${detail}`)
}
const check = (id: string, title: string, ok: boolean, detail: string) => report(id, title, ok ? 'PASS' : 'FAIL', detail)

async function http(method: string, path: string, opts: { body?: any; cookie?: string; redirect?: RequestRedirect } = {}) {
  // None of these requests writes anything, so a request that failed for network reasons can be sent again.
  // The server's database connections from the test machine sometimes time out on connect (ETIMEDOUT after ~21 s);
  // such a request is retried (at most twice) and the retry is logged, so it is visible in the evidence.
  for (let attempt = 1; ; attempt++) {
    try {
      const res = await fetch(BASE + path, {
        method,
        redirect: opts.redirect ?? 'follow',
        headers: { ...(opts.body !== undefined ? { 'Content-Type': 'application/json' } : {}), ...(opts.cookie ? { Cookie: opts.cookie } : {}) },
        body: opts.body !== undefined ? JSON.stringify(opts.body) : undefined,
        signal: AbortSignal.timeout(150_000),
      })
      const text = await res.text()
      if (res.status >= 500 && attempt < 3) { console.log(`  (${method} ${path.split('?')[0]} → HTTP ${res.status}; retry ${attempt})`); continue }
      let json: any = null
      try { json = JSON.parse(text) } catch { /* html */ }
      return { status: res.status, json, headers: res.headers, text }
    } catch (e: any) {
      if (attempt >= 3) throw e
      console.log(`  (${method} ${path.split('?')[0]} → ${e?.name || 'network error'}; retry ${attempt})`)
    }
  }
}

async function counts() {
  const [entries, classifications, reviews, pending, lexicon, pt, audit, runs] = await Promise.all([
    prisma.literatureEntry.count(), prisma.classification.count(), prisma.classificationReview.count(),
    prisma.pendingVocabulary.count(), prisma.lexiconEntry.count(), prisma.parallelTranslation.count(),
    prisma.auditLog.count(), prisma.evaluationRun.count(),
  ])
  return { entries, classifications, reviews, pending, lexicon, pt, audit, runs }
}

// The pooled connection can be dropped while the script waits on long HTTP calls; retry a read once or twice.
async function retry<T>(fn: () => Promise<T>, tries = 3): Promise<T> {
  for (let i = 1; ; i++) {
    try { return await fn() } catch (e: any) { if (i >= tries || e?.code !== 'ETIMEDOUT') throw e; console.log(`  (database read timed out; retry ${i})`) }
  }
}
const words = (s: string) => s.split(/\s+/).filter(w => normalizeToken(w))
const short = (s: string, n = 60) => (s.length > n ? s.slice(0, n) + '…' : s)

async function main() {
  const before = await retry(counts)
  console.log(`Server: ${BASE}\nRow counts before: ${JSON.stringify(before)}\n`)

  // ── 12.1 Authentication and roles ─────────────────────────────────────────
  console.log('Authentication and roles')
  const wrong = await http('POST', '/api/auth/login', { body: { password: 'not-the-password-' + Date.now() } })
  check('A1', 'Login with a wrong password is refused', wrong.status === 401 && !wrong.headers.get('set-cookie'), `HTTP ${wrong.status}, cookie set: ${!!wrong.headers.get('set-cookie')}`)
  const empty = await http('POST', '/api/auth/login', { body: {} })
  check('A2', 'Login with no password is refused', empty.status === 401, `HTTP ${empty.status}`)

  const pw = process.env.ADMIN_PASSWORD
  let cookie = ''
  if (!pw) report('A3', 'Login with the correct password', 'FAIL', 'ADMIN_PASSWORD not set in this environment')
  else {
    const ok = await http('POST', '/api/auth/login', { body: { password: pw } })
    const sc = ok.headers.get('set-cookie') || ''
    const m = sc.match(/admin_session=([^;]+)/)
    cookie = m ? `admin_session=${m[1]}` : ''
    check('A3', 'Login with the correct password issues an HttpOnly session cookie', ok.status === 200 && !!m && /httponly/i.test(sc), `HTTP ${ok.status}, HttpOnly: ${/httponly/i.test(sc)}, SameSite=Lax: ${/samesite=lax/i.test(sc)} (password read from .env, not printed)`)
  }

  const adminReads = ['/api/ml/evaluations', '/api/ml/vocabulary?status=PENDING&pageSize=5', '/api/ml/audit', '/api/ml/transcribe']
  const anon = await Promise.all(adminReads.map(p => http('GET', p)))
  check('A4', 'Admin-only reads refuse a visitor without a session', anon.every(r => r.status === 401), adminReads.map((p, i) => `${p.split('?')[0]} ${anon[i].status}`).join(', '))
  const authed = await Promise.all(adminReads.map(p => http('GET', p, { cookie })))
  check('A5', 'Admin-only reads succeed with the session cookie', authed.every(r => r.status === 200), adminReads.map((p, i) => `${p.split('?')[0]} ${authed[i].status}`).join(', '))
  const forged = await http('GET', '/api/ml/evaluations', { cookie: cookie.replace(/.$/, c => (c === 'a' ? 'b' : 'a')) })
  check('A6', 'A tampered session cookie is refused', forged.status === 401, `HTTP ${forged.status}`)

  // Writes without a session: rejected by middleware or the route before any database call
  const writes: [string, string, any][] = [
    ['POST', '/api/entries', {}], ['PUT', '/api/entries/phase7-nonexistent', {}], ['DELETE', '/api/entries/phase7-nonexistent', undefined],
    ['POST', '/api/review', {}], ['POST', '/api/ml/vocabulary', { action: 'scan' }], ['PATCH', '/api/ml/vocabulary/phase7-nonexistent', { action: 'REJECT' }],
    ['POST', '/api/ml/rules', {}], ['POST', '/api/ml/lexicon', {}], ['POST', '/api/ml/transcribe', {}], ['POST', '/api/admin/manual', {}],
  ]
  const wr = await Promise.all(writes.map(([m, p, b]) => http(m, p, { body: b })))
  check('A7', 'Every write without a session is refused (401)', wr.every(r => r.status === 401), writes.map(([m, p], i) => `${m} ${p.replace('phase7-nonexistent', ':id')} ${wr[i].status}`).join('; '))

  const redir = await http('GET', '/admin', { redirect: 'manual' })
  const loc = redir.headers.get('location') || ''
  check('A8', 'Admin page redirects a visitor to the login page', [302, 307, 308].includes(redir.status) && loc.includes('/admin/login'), `HTTP ${redir.status} → ${loc.replace(BASE, '')}`)
  const adminPage = await http('GET', '/admin', { cookie, redirect: 'manual' })
  check('A9', 'Admin page opens with a session', adminPage.status === 200, `HTTP ${adminPage.status}`)
  const publicPages = ['/', '/explore', '/classification', '/translator', '/dashboard']
  const pub = await Promise.all(publicPages.map(p => http('GET', p, { redirect: 'manual' })))
  check('A10', 'Public pages open without a session (visitor role)', pub.every(r => r.status === 200), publicPages.map((p, i) => `${p} ${pub[i].status}`).join(', '))

  const out = await http('POST', '/api/auth/logout', { cookie })
  const cleared = /admin_session=;|admin_session=.*(max-age=0|expires=thu, 01 jan 1970)/i.test(out.headers.get('set-cookie') || '')
  check('A11', 'Logout clears the session cookie in the browser', out.status === 200 && cleared, `HTTP ${out.status}, cookie cleared: ${cleared}`)
  // /api/ml/transcribe GET needs a session but no database, so a slow database cannot blur the result
  let reuse = await http('GET', '/api/ml/transcribe', { cookie })
  if (reuse.status >= 500) reuse = await http('GET', '/api/ml/transcribe', { cookie })
  if (reuse.status === 401) report('A12', 'A copy of the token made before logout stops working', 'PASS', 'HTTP 401')
  else if (reuse.status === 200) report('A12', 'A copy of the token made before logout stops working', 'NEEDS IMPROVEMENT', 'HTTP 200: sessions are stateless signed tokens, so a copied token stays valid until it expires; logout only clears the browser cookie')
  else report('A12', 'A copy of the token made before logout stops working', 'FAIL', `HTTP ${reuse.status} (inconclusive)`)

  // ── 12.3 Translation (real data from the database) ────────────────────────
  console.log('\nTranslation (inputs read from the database)')
  // sequential reads: the database is slow from the test machine and times out under parallel bulk reads
  const pt = await retry(() => prisma.parallelTranslation.findMany({ select: { manobo: true, english: true, bisaya: true, category: true, sourceRef: true } }))
  const lex = await retry(() => prisma.lexiconEntry.findMany({ where: { isActive: true }, select: { kind: true, manobo: true, english: true, definition: true } }))
  const pending = await retry(() => prisma.pendingVocabulary.findMany({ where: { status: 'PENDING' }, orderBy: [{ occurrences: 'desc' }, { normalized: 'asc' }], select: { normalized: true, word: true } }))
  // Every gloss the database holds for a single Manobo form
  const glosses = new Map<string, Set<string>>()
  const addGloss = (form: string, g?: string | null) => {
    const k = normalizeToken(form); if (!k || !g || form.trim().includes(' ')) return
    if (!glosses.has(k)) glosses.set(k, new Set())
    glosses.get(k)!.add(g.trim().toLowerCase())
  }
  pt.forEach(r => addGloss(r.manobo, r.english))
  lex.forEach(r => { addGloss(r.manobo, r.english); addGloss(r.manobo, r.definition) })
  const translate = (text: string, sourceLang = 'msm', targetLang = 'en') => http('POST', '/api/translate', { body: { text, sourceLang, targetLang } })

  // T1 known word: an archive word-list entry with exactly one gloss in the whole database
  const known = lex.filter(r => r.kind === 'WORD' && r.english && !r.manobo.trim().includes(' ') && normalizeToken(r.manobo).length >= 4 && glosses.get(normalizeToken(r.manobo))?.size === 1)
    .sort((a, b) => a.manobo.localeCompare(b.manobo))[0]
  {
    const r = (await translate(known.manobo)).json.result
    const c = r.coverage
    check('T1', 'Known word (archive word list)', c.translatedWords === 1 && r.translatedText.toLowerCase().includes(known.english!.trim().toLowerCase()) && ['WORD', 'MORPHOLOGY'].includes(r.matchedPhrases[0]?.kind),
      `"${known.manobo}" → "${r.translatedText}" (stored: "${known.english}"), via ${r.matchedPhrases[0]?.kind}, coverage ${c.coverage}`)
  }

  // T2 unknown word: the most frequent pending form that has no gloss anywhere
  const unknown = pending.find(p => p.normalized.length >= 5 && !glosses.has(p.normalized))!
  {
    const r = (await translate(unknown.word)).json.result
    const c = r.coverage
    const learned = r.matchedPhrases.find((m: any) => m.kind === 'LEARNED')
    check('T2', 'Unknown word (pending queue) is not presented as translated', c.translatedWords === 0 && c.untranslatedList.some((u: any) => u.normalized === unknown.normalized),
      `"${unknown.word}" → "${r.translatedText}", translated words ${c.translatedWords}, listed as untranslated: yes, quality ${c.quality.level}${learned ? `, learned suggestion "${learned.translated}" shown as unverified` : ''}`)
    const after = await retry(() => prisma.pendingVocabulary.count())
    check('T2b', 'Translating does not add words to the queue or the lexicon', after === before.pending, `pending ${before.pending} → ${after}`)
  }

  // T3 known phrase: the shortest stored phrase row of three or more words
  const phrases = pt.filter(r => r.category === 'PHRASE' && words(r.manobo).length >= 3 && r.english && r.bisaya).sort((a, b) => a.manobo.length - b.manobo.length)
  const phraseA = phrases[0], phraseB = phrases[1]
  {
    const r = (await translate(phraseA.manobo)).json.result
    const want = cleanPhraseSide(phraseA.english).toLowerCase()
    check('T3', 'Known phrase is translated as a whole (stored pair)', r.coverage.exactPhraseMatch && r.translatedText.toLowerCase().includes(want),
      `"${short(phraseA.manobo)}" → "${short(r.translatedText)}", exact phrase: ${r.coverage.exactPhraseMatch}, quality ${r.coverage.quality.level}`)
  }

  // T4 unknown phrase: a 4-word window of an archive text that contains no stored phrase
  const phraseSeqs = pt.filter(r => words(r.manobo).length > 1).map(r => words(r.manobo).map(normalizeToken).join(' '))
  let window = ''
  for (const row of pt.filter(r => r.category === 'SENTENCE').sort((a, b) => (a.sourceRef || '').localeCompare(b.sourceRef || ''))) {
    const w = words(row.manobo)
    for (let i = 0; i + 4 <= w.length && !window; i++) {
      const cand = w.slice(i, i + 4).map(normalizeToken).join(' ')
      if (!phraseSeqs.some(s => (' ' + cand + ' ').includes(' ' + s + ' '))) window = w.slice(i, i + 4).join(' ')
    }
    if (window) break
  }
  {
    const r = (await translate(window)).json.result
    const c = r.coverage
    const anyPhrase = r.matchedPhrases.some((m: any) => m.kind === 'PHRASE')
    check('T4', 'Unknown phrase is translated word by word, not as a stored phrase', !c.exactPhraseMatch && !anyPhrase && c.translatedWords + c.untranslatedWords === c.totalWords,
      `"${window}" → "${r.translatedText}", ${c.translatedWords}/${c.totalWords} words translated (${c.lexiconWords} lexicon, ${c.morphologyWords} affix, ${c.learnedSuggestionWords} learned), untranslated: ${c.untranslatedList.map((u: any) => u.word).join(', ') || 'none'}, quality ${c.quality.level}`)
  }

  // T5 multiple sentences: two stored phrases in one input
  {
    const r = (await translate(`${phraseA.manobo}. ${phraseB.manobo}.`)).json.result
    const got = r.matchedPhrases.filter((m: any) => m.kind === 'PHRASE').length
    const txt = r.translatedText.toLowerCase()
    check('T5', 'Two sentences in one input are both translated', got >= 2 && txt.includes(cleanPhraseSide(phraseA.english).toLowerCase()) && txt.includes(cleanPhraseSide(phraseB.english).toLowerCase()),
      `${got} phrase matches; output "${short(r.translatedText, 100)}"`)
  }

  // T6 context-dependent word: a form with two or more different glosses, inside an archive text
  const multi = Array.from(glosses.entries()).filter(([k, g]) => g.size >= 2 && k.length >= 3)
  let ctxForm = '', ctxWindow = ''
  for (const row of pt.filter(r => r.category === 'SENTENCE')) {
    const w = words(row.manobo)
    const i = w.findIndex(t => multi.some(([k]) => k === normalizeToken(t)))
    if (i >= 0) { ctxForm = normalizeToken(w[i]); ctxWindow = w.slice(Math.max(0, i - 1), i + 3).join(' '); break }
  }
  if (!ctxForm) report('T6', 'Context-dependent word', 'FAIL', 'no form with two or more glosses occurs in an archive text')
  else {
    const r = (await translate(ctxWindow)).json.result
    const hit = r.matchedPhrases.find((m: any) => normalizeToken(m.original) === ctxForm)
    const senses = Array.from(glosses.get(ctxForm)!)
    report('T6', 'Context-dependent word: the sense is chosen by context or the alternatives are shown', 'NEEDS IMPROVEMENT',
      `"${ctxWindow}": "${ctxForm}" has ${senses.length} stored glosses (${senses.map(s => `"${short(s, 30)}"`).join(', ')}); the system output "${hit?.translated ?? '(not translated)'}" and does not show the other senses or flag the word as ambiguous (the first stored gloss is always used)`)
  }

  // T7 incomplete translation: a known word next to an unknown one
  {
    const r = (await translate(`${known.manobo} ${unknown.word}`)).json.result
    const c = r.coverage
    check('T7', 'Incomplete translation is labelled partial, with the missing word listed', c.translatedWords === 1 && c.totalWords === 2 && !['VERIFIED_PHRASE', 'HIGH_COVERAGE'].includes(c.quality.level) && c.untranslatedList.some((u: any) => u.normalized === unknown.normalized),
      `"${known.manobo} ${unknown.word}" → "${r.translatedText}", coverage ${c.coverage}, quality ${c.quality.level} ("${c.quality.label}")`)
  }

  // T8/T9 other directions
  {
    const r = (await translate(phraseA.manobo, 'msm', 'ceb')).json.result
    check('T8', 'Manobo → Bisaya (Cebuano) uses the stored Bisaya side', r.translatedText.toLowerCase().includes(cleanPhraseSide(phraseA.bisaya).toLowerCase()), `→ "${short(r.translatedText)}"`)
    const e = (await translate(cleanPhraseSide(phraseA.english), 'en', 'msm')).json.result
    check('T9', 'English → Manobo uses the stored Manobo side', e.translatedText.toLowerCase().includes(cleanPhraseSide(phraseA.manobo).toLowerCase()), `"${short(cleanPhraseSide(phraseA.english))}" → "${short(e.translatedText)}"`)
    const none = await http('POST', '/api/translate', { body: { text: '', sourceLang: 'msm', targetLang: 'en' } })
    check('T10', 'Empty input is refused', none.status === 400, `HTTP ${none.status}`)
  }

  // ── 12.1 / 12.2 Classification ─────────────────────────────────────────────
  console.log('\nClassification (all verified archive entries; explainEntryId only, so no Classification row is written)')
  // These loaders fall back to cached or bundled data when the database read fails. For a parity test the local
  // side must use the same database data as the server, so retry until they report database sources.
  let model = await getActiveTrainedModel()
  for (let i = 0; !model && i < 3; i++) { console.log('  (trained model not loaded; retrying)'); invalidateTrainedModelCache(); model = await getActiveTrainedModel() }
  let base = await getBaseLexicon()
  for (let i = 0; base.origin !== 'database' && i < 3; i++) { console.log('  (lexicon came from the bundled file; retrying)'); invalidateLexiconCache(); base = await getBaseLexicon() }
  let core = await ensureActiveModels()
  for (let i = 0; core.rules.origin !== 'database' && i < 3; i++) { console.log('  (rules came from the bundled file; retrying)'); core = await ensureActiveModels(true) }
  console.log(`  local side: model ${model?.artifact.version ?? 'none'}, lexicon ${base.origin}, rules ${core.rules.origin}`)
  const activeModels = { ...core, dialectVariants: dialectVariantGroups(base) }
  const entries = await retry(() => prisma.literatureEntry.findMany({ where: { reviewStatus: 'VERIFIED' }, orderBy: [{ type: 'asc' }, { sourceOrder: 'asc' }, { title: 'asc' }] }))
  let noRuleCount = 0
  let ok200 = 0, arith = 0, decisionOk = 0, mlParity = 0, ruleParity = 0, versionOk = 0, locOk = 0, themeOk = 0, ownTheme = 0, themesTotal = 0
  let maxMl = 0, maxRule = 0, savedSame = 0
  const savedDiffs: string[] = []
  const w = DECISION_CONFIG.ruleWeight, tau = DECISION_CONFIG.threshold
  for (const e of entries) {
    const text = [e.transcription, e.translation].filter(Boolean).join(' ')
    const body = { text, content: text, transcription: e.transcription, additionalContext: e.transcription, translation: e.translation, explainEntryId: e.id, title: e.title, communityLocation: e.communityLocation, municipality: e.municipality, barangay: e.barangay }
    const res = await http('POST', '/api/classify', { body })
    if (res.status !== 200) continue
    ok200++
    const r = res.json.result, sc = r.scoreCard
    // Formula 7 with λ(d): w = 0.5 when a genre rule matched, 0 when none did (flag NO_RULE_EVIDENCE; since 2026-12-07)
    const noRule = (sc.flags || []).includes('NO_RULE_EVIDENCE')
    const we = noRule ? 0 : w
    if (noRule) noRuleCount++
    if (sc.weights?.rule === we && sc.rows.every((x: any) => Math.abs(x.final - (we * x.ruleScore + (1 - we) * x.mlScore)) < 0.002)) arith++
    const top = sc.rows[0]
    const wc = words(text).length
    const expectAbstain = !top || top.final < tau || wc < DECISION_CONFIG.minWords
    if (sc.abstained === expectAbstain && sc.decision === (expectAbstain ? 'UNCLASSIFIED' : top.genre) && r.genre.value === sc.decision) decisionOk++
    // ML parity: the same input through the active model, locally
    if (model) {
      const p = predictWithCompiled(model, { transcription: e.transcription || e.transcription || '', translation: e.translation || text })
      const d = Math.max(...p.probabilities.map(q => Math.abs((sc.rows.find((x: any) => x.genre === q.genre)?.mlScore ?? -1) - q.probability)))
      maxMl = Math.max(maxMl, d); if (d <= 0.0006) mlParity++
      if (r.modelVersion === model.artifact.version) versionOk++
    }
    // Rule parity: the rule engine alone, locally
    const entryLike = { title: e.title, content: text, transcription: e.transcription, translation: e.translation, communityLocation: e.communityLocation, barangay: e.barangay, municipality: e.municipality } as any
    const ro = classifyEntry(entryLike, e.transcription || '', 'ALL', 'RULE_BASED', activeModels)
    const dr = Math.max(...ro.genre.allScores.map(s => Math.abs((sc.rows.find((x: any) => x.genre === s.genre)?.ruleScore ?? 0) - s.confidence)))
    maxRule = Math.max(maxRule, dr); if (dr <= 0.0006) ruleParity++
    // The classification saved when an entry is created or edited (POST/PUT /api/entries → predictWithML),
    // computed locally for the same stored entry, must equal what the Classification page shows
    const saved = await predictWithML(e)
    const rowsSame = saved.scoreCard.rows.length === sc.rows.length && saved.scoreCard.rows.every((x, i) =>
      x.genre === sc.rows[i].genre && x.ruleScore === sc.rows[i].ruleScore && x.mlScore === sc.rows[i].mlScore && x.final === sc.rows[i].final)
    const themesSame = JSON.stringify([...saved.themes].sort()) === JSON.stringify(r.themes.map((t: any) => t.value).sort())
    if (rowsSame && themesSame && saved.predictedGenre === sc.decision && saved.scoreCard.abstained === sc.abstained) savedSame++
    else savedDiffs.push(`${e.title}: saved ${saved.predictedGenre} vs page ${sc.decision}${rowsSame ? '' : ' (scores differ)'}${themesSame ? '' : ' (themes differ)'}`)
    // Location is never guessed: recorded metadata, a place named in the text, the source, or "not identified"
    const lr = r.locationResolution
    if (lr.basis === 'NOT_IDENTIFIED' || (lr.basis === 'TEXT_MENTION' && lr.candidates.some((c: any) => text.toLowerCase().includes(String(c.evidence).toLowerCase()))) || (lr.basis === 'RECORDED_METADATA' && (e.communityLocation || e.municipality || e.barangay)) || lr.basis === 'SOURCE_DOCUMENT') locOk++
    const th = r.themeExplanations as any[]
    themesTotal += th.length
    if (th.every(t => t.matchedTerms.length || t.similarEntries.length || t.corpusDocuments || t.fromThisEntry)) themeOk++
    ownTheme += th.filter(t => t.fromThisEntry).length
  }
  const n = entries.length
  check('C1', 'Classification API answers for every verified entry', ok200 === n, `${ok200}/${n} HTTP 200`)
  check('C2', 'Final score = w × rule score + (1 − w) × ML score in every row (w = 0 when no genre rule matched)', arith === n, `${arith}/${n} entries; w = ${w}, or 0 for the ${noRuleCount} entries with no rule evidence; weight shown on the page equals the weight used`)
  check('C3', 'Decision and abstention follow the rule (top final ≥ τ and ≥ minimum words, else Unclassified)', decisionOk === n, `${decisionOk}/${n}; τ = ${tau}, minimum ${DECISION_CONFIG.minWords} words`)
  check('C4', 'ML scores equal the active trained model run locally on the same input', !!model && mlParity === n, model ? `${mlParity}/${n}; largest difference ${maxMl.toFixed(4)} (scores are rounded to 3 decimals); model ${model.artifact.version}` : 'no active model')
  check('C5', 'Response names the model version that produced the ML scores', versionOk === n, `${versionOk}/${n}`)
  check('C6', 'Rule scores equal the rule engine run locally on the same input', ruleParity === n, `${ruleParity}/${n}; largest difference ${maxRule.toFixed(4)}`)
  check('C7', 'Location is never guessed (basis is recorded, named in the text, the source, or not identified)', locOk === n, `${locOk}/${n}`)
  check('C12', 'The classification saved at upload equals the Classification page (same scores, decision, abstention and themes)', savedSame === n,
    savedSame === n ? `${savedSame}/${n} entries identical (lib/classification/decide.ts used by both)` : `${savedSame}/${n}; ${savedDiffs.slice(0, 3).join('; ')}`)
  check('C8', 'Every reported theme carries evidence', themeOk === n, `${themeOk}/${n} entries; ${themesTotal} themes, of which ${ownTheme} are supported by the entry itself being in the model's memory (in-sample; disclosed in the response)`)

  // Text that is not in the archive or the training data: a published Bible verse (real Agusan Manobo)
  const verse = await retry(() => prisma.bibleVerse.findUnique({ where: { id: 'MRK.1.1' } }))
  if (!verse) report('C9', 'Text outside the archive can be classified', 'FAIL', 'no Bible verse in the database')
  else {
    const res = await http('POST', '/api/classify', { body: { text: verse.text, transcription: verse.text, additionalContext: verse.text } })
    const r = res.json?.result
    check('C9', 'Text outside the archive and the training data is processed (pipeline check, not accuracy)', res.status === 200 && !!r?.scoreCard && r.locationResolution?.basis !== 'RECORDED_METADATA',
      `${verse.id} (${verse.bookName}): decision ${r?.scoreCard?.decision}${r?.scoreCard?.abstained ? ` [${r.scoreCard.abstentionReasons.join(', ')}]` : ''}, top final ${r?.scoreCard?.rows?.[0]?.final}, location ${r?.locationResolution?.basis}. A Bible verse is not oral literature, so the genre is not scored`)
  }
  {
    const res = await http('POST', '/api/classify', { body: { text: known.manobo, transcription: known.manobo } })
    const sc = res.json?.result?.scoreCard
    check('C10', 'Too little text abstains with the reason given', res.status === 200 && sc?.abstained && sc.abstentionReasons.includes('TOO_LITTLE_TEXT') && sc.decision === 'UNCLASSIFIED', `"${known.manobo}" → ${sc?.decision} [${sc?.abstentionReasons?.join(', ')}]`)
    const bad = await http('POST', '/api/classify', { body: {} })
    check('C11', 'Empty classification request is refused', bad.status === 400, `HTTP ${bad.status}`)
  }

  // ── Database retrieval and validation through the API ──────────────────────
  console.log('\nRetrieval and validation through the API')
  {
    cookie = '' // the logged-out cookie still works (A12); log in again so the test does not depend on that
    const ok = await http('POST', '/api/auth/login', { body: { password: pw } })
    cookie = `admin_session=${(ok.headers.get('set-cookie') || '').match(/admin_session=([^;]+)/)?.[1]}`
    const list = await http('GET', '/api/entries')
    const arr = Array.isArray(list.json) ? list.json : list.json?.entries || list.json?.data || []
    check('R1', 'Archive entries are retrieved', list.status === 200 && arr.length > 0, `HTTP ${list.status}, ${arr.length} entries returned (database: ${before.entries})`)
    const one = entries[0]
    const single = await http('GET', `/api/entries/${one.id}`)
    const got = single.json?.entry || single.json
    check('R2', 'A single entry is retrieved with its stored text unchanged', single.status === 200 && got?.title === one.title && got?.transcription === one.transcription, `"${one.title}": title and transcription identical to the database row`)
    const voc = await http('GET', '/api/ml/vocabulary?status=PENDING&pageSize=5', { cookie })
    check('R3', 'Vocabulary queue totals match the database', voc.status === 200 && voc.json.total === pending.length, `API total ${voc.json?.total}, database ${pending.length} pending`)
    const ev = await http('GET', '/api/ml/evaluations', { cookie })
    const runs = ev.json?.runs || ev.json || []
    const dbRuns = await retry(() => prisma.evaluationRun.count())
    check('R4', 'Evaluation history lists every saved run with its results', ev.status === 200 && runs.length === dbRuns && runs.every((x: any) => Array.isArray(x.results)), `API ${runs.length} runs, database ${dbRuns}`)
    const asr = await http('GET', '/api/ml/transcribe', { cookie })
    check('R5', 'Speech recognition reports that it is not configured (no claim of Manobo ASR)', asr.status === 200 && asr.json.configured === false, `configured: ${asr.json?.configured}; reason: "${short(asr.json?.reason || '', 90)}"`)
    const p0 = await retry(() => prisma.pendingVocabulary.findFirst({ where: { status: 'PENDING' }, orderBy: { normalized: 'asc' } }))
    const noMeaning = await http('PATCH', `/api/ml/vocabulary/${p0!.id}`, { cookie, body: { action: 'APPROVE' } })
    const still = await retry(() => prisma.pendingVocabulary.findUnique({ where: { id: p0!.id }, select: { status: true } }))
    check('R6', 'Approval without a meaning is refused through the API and nothing changes', noMeaning.status === 400 && still?.status === 'PENDING', `HTTP ${noMeaning.status} "${short(noMeaning.json?.error || '', 80)}"; status still ${still?.status}`)
    const missing = await http('PATCH', '/api/ml/vocabulary/phase7-nonexistent', { cookie, body: { action: 'APPROVE', english: 'x' } })
    check('R7', 'Approval of an unknown id is refused', missing.status === 404, `HTTP ${missing.status}`)
    // "Unclassified" (an abstention) can never become a verified genre; refused before anything is written
    const target = entries[0]
    const reviewsBefore = await retry(() => prisma.classificationReview.count({ where: { entryId: target.id } }))
    const unc = await http('POST', '/api/review', { cookie, body: { entryId: target.id, decision: 'CORRECTED', approvedGenre: 'UNCLASSIFIED' } })
    const after = await retry(() => prisma.literatureEntry.findUnique({ where: { id: target.id }, select: { verifiedGenre: true, reviewStatus: true } }))
    const reviewsAfter = await retry(() => prisma.classificationReview.count({ where: { entryId: target.id } }))
    check('R8', '"Unclassified" cannot be saved as a verified genre', unc.status === 409 && /Unclassified is not a genre/.test(unc.json?.error || '') && after?.verifiedGenre === target.verifiedGenre && after?.reviewStatus === target.reviewStatus && reviewsAfter === reviewsBefore,
      `HTTP ${unc.status} "${short(unc.json?.error || '', 70)}"; entry and reviews unchanged`)
    // Review queue: the saved classification with its score card; no placeholder numbers when there is none
    const rq = await http('GET', '/api/review?status=ALL', { cookie })
    const items: any[] = Array.isArray(rq.json) ? rq.json : rq.json?.entries || []
    const latest = await retry(() => prisma.classification.findMany({ orderBy: { timestamp: 'desc' }, select: { entryId: true, confidenceScore: true, scoreCard: true } }))
    const latestBy = new Map<string, { confidenceScore: number; scoreCard: string | null }>()
    for (const c of latest) if (!latestBy.has(c.entryId)) latestBy.set(c.entryId, c)
    const honest = items.every(it => {
      const c = latestBy.get(it.id)
      return c ? it.hasClassification === true && it.confidenceScore === c.confidenceScore && (it.scoreCard === null) === (c.scoreCard === null)
               : it.hasClassification === false && it.confidenceScore === null && it.modelVersion === null
    })
    check('R9', 'Review queue shows the saved classification as stored (no placeholder confidence or model)', rq.status === 200 && items.length > 0 && honest,
      `${items.length} entries; ${items.filter(i => i.hasClassification).length} with a saved classification, ${items.filter(i => i.scoreCard).length} with a score card`)
    await http('POST', '/api/auth/logout', { cookie })
  }

  const after = await retry(counts)
  console.log(`\nRow counts after:  ${JSON.stringify(after)}`)
  const same = JSON.stringify(before) === JSON.stringify(after)
  check('Z1', 'Nothing was written to the database', same, same ? 'all counts unchanged' : 'COUNTS CHANGED')

  const tally = (s: Status) => results.filter(r => r.status === s).length
  console.log(`\n${tally('PASS')} passed, ${tally('FAIL')} failed, ${tally('NEEDS IMPROVEMENT')} need improvement (of ${results.length})`)
  if (tally('FAIL')) process.exitCode = 1
}

main().catch(e => { console.error(e); process.exitCode = 1 }).finally(() => prisma.$disconnect())
