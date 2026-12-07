'use client'

// Lexicon dashboard + pending-vocabulary review queue.
// Words found in the archive but not in the lexicon wait here. Nothing becomes a lexicon entry until
// an administrator gives it a meaning and approves it; possible duplicates are only shown, never merged.

import { Fragment, useCallback, useEffect, useState } from 'react'

interface Context { sourceType: string; sourceId: string; sourceTitle: string; line: string; count: number }
interface DupHint { form: string; lexiconId?: string; pendingId?: string; gloss?: string; similarity: number; reason: 'SPELLING_VARIANT' | 'AFFIXED_FORM' | 'SIMILAR_SPELLING' }
interface Item {
  id: string
  word: string
  normalized: string
  occurrences: number
  contexts: Context[]
  bibleAttested: boolean
  possibleDuplicates: DupHint[]
  status: 'PENDING' | 'APPROVED' | 'REJECTED'
  proposedEnglish: string | null
  proposedBisaya: string | null
  proposedDefinition: string | null
  proposedPos: string | null
  proposedDialect: string | null
  reviewedBy: string | null
  reviewedAt: string | null
  reviewNotes: string | null
  approvedLexiconId: string | null
}
interface Stats {
  lexicon: { wordRows: number; distinctWordForms: number }
  baseline266: { rows: number; distinctForms: number }
  reviewedAdditions: number
  queue: { pending: number; approved: number; rejected: number }
  sources: { source: string; count: number }[]
  recentAdditions: { id: string; manobo: string; english: string | null; bisaya: string | null; reviewedBy: string | null; reviewedAt: string | null }[]
  definitions: Record<string, string>
}
interface Draft {
  manobo: string; english: string; bisaya: string; definition: string; partOfSpeech: string
  dialect: string; exampleSentence: string; notes: string; allowExistingForm: boolean
}

// Revision target set in the panel revision plan; shown as progress only, never used in any computation.
const TARGET_FORMS = 1000
const PAGE_SIZE = 25

const card: React.CSSProperties = { background: 'var(--bg-surface)', border: '1px solid var(--border-color)', borderRadius: '14px', padding: '20px' }
const input: React.CSSProperties = {
  width: '100%', padding: '9px 11px', borderRadius: '8px', border: '1px solid var(--border-color)',
  background: 'var(--bg-primary, transparent)', color: 'var(--text-primary)', fontSize: '13px', boxSizing: 'border-box',
}
const btn: React.CSSProperties = { padding: '10px 18px', borderRadius: '8px', border: 'none', background: 'var(--primary-red, #8F000D)', color: '#fff', fontWeight: 700, fontSize: '13px', cursor: 'pointer' }
const ghost: React.CSSProperties = { padding: '6px 12px', borderRadius: '6px', border: '1px solid var(--border-color)', background: 'transparent', color: 'var(--text-secondary)', fontWeight: 600, fontSize: '12px', cursor: 'pointer' }
const label: React.CSSProperties = { fontSize: '12px', fontWeight: 700, color: 'var(--text-secondary)', display: 'block', marginBottom: '4px' }
const muted: React.CSSProperties = { fontSize: '12px', color: 'var(--text-muted, var(--text-secondary))' }

const REASON_LABEL: Record<DupHint['reason'], string> = {
  SPELLING_VARIANT: 'spelling variant (o/u, doubled letter, hyphen)',
  AFFIXED_FORM: 'affix + listed word',
  SIMILAR_SPELLING: 'similar spelling',
}

const draftFrom = (i: Item): Draft => ({
  manobo: i.word,
  english: i.proposedEnglish || '',
  bisaya: i.proposedBisaya || '',
  definition: i.proposedDefinition || '',
  partOfSpeech: i.proposedPos || '',
  dialect: i.proposedDialect || '',
  exampleSentence: i.contexts.find(c => c.sourceType !== 'IMPORT')?.line || '',
  notes: i.reviewNotes || '',
  allowExistingForm: false,
})

function Stat({ value, title, sub }: { value: string | number; title: string; sub?: string }) {
  return (
    <div style={{ ...card, padding: '16px' }}>
      <div style={{ fontSize: '26px', fontWeight: 800, color: 'var(--text-primary)' }}>{value}</div>
      <div style={{ fontSize: '13px', fontWeight: 700, color: 'var(--text-secondary)' }}>{title}</div>
      {sub && <div style={{ ...muted, marginTop: '4px' }}>{sub}</div>}
    </div>
  )
}

export default function VocabularyReview() {
  const [stats, setStats] = useState<Stats | null>(null)
  const [items, setItems] = useState<Item[]>([])
  const [total, setTotal] = useState(0)
  const [counts, setCounts] = useState<Record<string, number>>({})
  const [status, setStatus] = useState<'PENDING' | 'APPROVED' | 'REJECTED' | ''>('PENDING')
  const [query, setQuery] = useState('')
  const [sort, setSort] = useState('occurrences')
  const [attestedOnly, setAttestedOnly] = useState(false)
  const [dupesOnly, setDupesOnly] = useState(false)
  const [page, setPage] = useState(1)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [message, setMessage] = useState<{ type: 'success' | 'error'; text: string } | null>(null)
  const [openId, setOpenId] = useState<string | null>(null)
  const [draft, setDraft] = useState<Draft | null>(null)
  const [conflict, setConflict] = useState<{ id: string; manobo: string; english: string | null; bisaya: string | null }[] | null>(null)
  const [busy, setBusy] = useState(false)
  const [scanning, setScanning] = useState(false)

  const loadStats = useCallback(async () => {
    try {
      const res = await fetch('/api/ml/vocabulary/stats')
      const data = await res.json()
      if (res.ok) setStats(data)
    } catch { /* the queue below still works without the dashboard */ }
  }, [])

  const load = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      const sp = new URLSearchParams({ page: String(page), pageSize: String(PAGE_SIZE), sort })
      if (status) sp.set('status', status)
      if (query.trim()) sp.set('q', query.trim())
      if (attestedOnly) sp.set('attested', '1')
      if (dupesOnly) sp.set('duplicates', '1')
      const res = await fetch(`/api/ml/vocabulary?${sp}`)
      const data = await res.json()
      if (!res.ok) throw new Error(data.error || 'Failed to load the queue')
      setItems(data.items)
      setTotal(data.total)
      setCounts(data.counts || {})
    } catch (err: any) {
      setError(err.message)
    } finally {
      setLoading(false)
    }
  }, [page, sort, status, query, attestedOnly, dupesOnly])

  useEffect(() => { loadStats() }, [loadStats])
  useEffect(() => {
    const t = setTimeout(load, 250) // debounce typing in the search box
    return () => clearTimeout(t)
  }, [load])

  const refresh = async () => { await Promise.all([load(), loadStats()]) }

  const open = (i: Item) => {
    if (openId === i.id) { setOpenId(null); setDraft(null); return }
    setOpenId(i.id)
    setDraft(draftFrom(i))
    setConflict(null)
    setMessage(null)
  }

  const patch = async (id: string, body: Record<string, unknown>) => {
    const res = await fetch(`/api/ml/vocabulary/${id}`, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
    const data = await res.json()
    return { res, data }
  }

  const approve = async (i: Item) => {
    if (!draft) return
    setBusy(true)
    setMessage(null)
    try {
      const { res, data } = await patch(i.id, { action: 'APPROVE', ...draft })
      if (res.status === 409 && Array.isArray(data.details)) { setConflict(data.details); throw new Error(data.error) }
      if (!res.ok) throw new Error(data.error || 'Approval failed')
      setMessage({ type: 'success', text: `"${draft.manobo}" added to the lexicon. The translator uses it within a minute.` })
      setOpenId(null); setDraft(null); setConflict(null)
      await refresh()
    } catch (err: any) {
      setMessage({ type: 'error', text: err.message })
    } finally {
      setBusy(false)
    }
  }

  const reject = async (i: Item) => {
    if (!draft) return
    if (!confirm(`Reject "${i.word}"? It stays in the queue as REJECTED and is not added to the lexicon.`)) return
    setBusy(true)
    setMessage(null)
    try {
      const { res, data } = await patch(i.id, { action: 'REJECT', notes: draft.notes })
      if (!res.ok) throw new Error(data.error || 'Reject failed')
      setMessage({ type: 'success', text: `"${i.word}" rejected.` })
      setOpenId(null); setDraft(null)
      await refresh()
    } catch (err: any) {
      setMessage({ type: 'error', text: err.message })
    } finally {
      setBusy(false)
    }
  }

  const saveDraft = async (i: Item) => {
    if (!draft) return
    setBusy(true)
    setMessage(null)
    try {
      const { res, data } = await patch(i.id, {
        action: 'UPDATE', word: draft.manobo, proposedEnglish: draft.english, proposedBisaya: draft.bisaya,
        proposedDefinition: draft.definition, proposedPos: draft.partOfSpeech, proposedDialect: draft.dialect, reviewNotes: draft.notes,
      })
      if (!res.ok) throw new Error(data.error || 'Save failed')
      setMessage({ type: 'success', text: `Draft saved for "${draft.manobo}". It is still pending.` })
      await load()
    } catch (err: any) {
      setMessage({ type: 'error', text: err.message })
    } finally {
      setBusy(false)
    }
  }

  const scan = async () => {
    setScanning(true)
    setMessage(null)
    try {
      const res = await fetch('/api/ml/vocabulary', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action: 'scan' }) })
      const data = await res.json()
      if (!res.ok) throw new Error(data.error || 'Scan failed')
      const s = data.summary
      setMessage({ type: 'success', text: `Scanned ${s.sourcesScanned} entries (${s.totalWords} words, ${s.knownWords} already in the lexicon). ${s.candidateForms} word forms are not in the lexicon: ${s.created} new in the queue, ${s.updated} updated.` })
      setPage(1)
      await refresh()
    } catch (err: any) {
      setMessage({ type: 'error', text: err.message })
    } finally {
      setScanning(false)
    }
  }

  const pages = Math.max(1, Math.ceil(total / PAGE_SIZE))
  const progress = stats ? Math.min(100, (stats.lexicon.distinctWordForms / TARGET_FORMS) * 100) : 0
  const set = (k: keyof Draft) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) =>
    setDraft(d => (d ? { ...d, [k]: e.target.value } : d))

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '20px', marginBottom: '28px' }}>
      {/* ── Lexicon dashboard ───────────────────────────── */}
      <div style={card}>
        <h2 style={{ margin: '0 0 4px', fontSize: '18px', color: 'var(--text-primary)' }}>Lexicon dashboard</h2>
        <p style={{ ...muted, margin: '0 0 16px' }}>All figures are counted from the database when this page loads.</p>
        {!stats ? (
          <p style={muted}>Loading figures…</p>
        ) : (
          <>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(170px, 1fr))', gap: '12px' }}>
              <Stat value={stats.lexicon.distinctWordForms} title="Distinct word forms" sub={`${stats.lexicon.wordRows} word rows (one per meaning)`} />
              <Stat value={stats.baseline266.rows} title="Original lexicon rows" sub={`${stats.baseline266.distinctForms} distinct forms (BASELINE_266)`} />
              <Stat value={stats.reviewedAdditions} title="Reviewed additions" sub="approved from the queue" />
              <Stat value={stats.queue.pending} title="Waiting for review" sub={`${stats.queue.approved} approved · ${stats.queue.rejected} rejected`} />
            </div>
            <div style={{ marginTop: '16px' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', ...muted }}>
                <span>Progress toward the revision target of {TARGET_FORMS.toLocaleString()} distinct reviewed word forms</span>
                <span>{stats.lexicon.distinctWordForms} / {TARGET_FORMS.toLocaleString()}</span>
              </div>
              <div style={{ height: '8px', borderRadius: '4px', background: 'var(--border-color)', marginTop: '6px', overflow: 'hidden' }}>
                <div style={{ width: `${progress}%`, height: '100%', background: 'var(--primary-red, #8F000D)' }} />
              </div>
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))', gap: '16px', marginTop: '18px' }}>
              <div>
                <h3 style={{ fontSize: '14px', margin: '0 0 8px', color: 'var(--text-primary)' }}>Word rows by source</h3>
                <table style={{ width: '100%', fontSize: '12px', borderCollapse: 'collapse' }}>
                  <tbody>
                    {stats.sources.slice(0, 8).map(s => (
                      <tr key={s.source} style={{ borderBottom: '1px solid var(--border-color)' }}>
                        <td style={{ padding: '5px 4px', color: 'var(--text-secondary)' }}>{s.source}</td>
                        <td style={{ padding: '5px 4px', textAlign: 'right', fontWeight: 700 }}>{s.count}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <div>
                <h3 style={{ fontSize: '14px', margin: '0 0 8px', color: 'var(--text-primary)' }}>Latest reviewed additions</h3>
                {stats.recentAdditions.length === 0 ? (
                  <p style={muted}>None yet. Approved words appear here with the reviewer and date.</p>
                ) : (
                  <table style={{ width: '100%', fontSize: '12px', borderCollapse: 'collapse' }}>
                    <tbody>
                      {stats.recentAdditions.map(r => (
                        <tr key={r.id} style={{ borderBottom: '1px solid var(--border-color)' }}>
                          <td style={{ padding: '5px 4px', fontWeight: 700 }}>{r.manobo}</td>
                          <td style={{ padding: '5px 4px', color: 'var(--text-secondary)' }}>{[r.english, r.bisaya].filter(Boolean).join(' / ')}</td>
                          <td style={{ padding: '5px 4px', ...muted, textAlign: 'right' }}>
                            {r.reviewedBy || '—'} · {r.reviewedAt ? new Date(r.reviewedAt).toLocaleDateString() : '—'}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                )}
              </div>
            </div>
          </>
        )}
      </div>

      {/* ── Review queue ────────────────────────────────── */}
      <div style={card}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '12px', flexWrap: 'wrap' }}>
          <div>
            <h2 style={{ margin: '0 0 4px', fontSize: '18px', color: 'var(--text-primary)' }}>Vocabulary review queue</h2>
            <p style={{ ...muted, margin: 0, maxWidth: '640px' }}>
              Words in the archive that are not in the lexicon. A word is added only when you give it a meaning and approve it.
              Similar words are shown as hints; they are never merged automatically, because similar spellings can have different meanings.
            </p>
          </div>
          <button type="button" style={{ ...btn, opacity: scanning ? 0.6 : 1 }} disabled={scanning} onClick={scan}>
            {scanning ? 'Scanning…' : 'Scan archive entries'}
          </button>
        </div>

        <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', marginTop: '16px', alignItems: 'center' }}>
          {(['PENDING', 'APPROVED', 'REJECTED', ''] as const).map(s => (
            <button
              key={s || 'ALL'}
              type="button"
              onClick={() => { setStatus(s); setPage(1) }}
              style={{ ...ghost, ...(status === s ? { background: 'var(--primary-red, #8F000D)', color: '#fff', borderColor: 'var(--primary-red, #8F000D)' } : {}) }}
            >
              {s ? `${s[0]}${s.slice(1).toLowerCase()} (${counts[s] || 0})` : `All (${Object.values(counts).reduce((a, b) => a + b, 0)})`}
            </button>
          ))}
          <input aria-label="Search pending words" style={{ ...input, width: '220px' }} placeholder="Search word or context…" value={query} onChange={e => { setQuery(e.target.value); setPage(1) }} />
          <select aria-label="Sort pending words" style={{ ...input, width: '170px' }} value={sort} onChange={e => { setSort(e.target.value); setPage(1) }}>
            <option value="occurrences">Most frequent</option>
            <option value="alpha">A–Z</option>
            <option value="newest">Newest</option>
            <option value="reviewed">Recently reviewed</option>
          </select>
          <label style={{ ...muted, display: 'flex', gap: '4px', alignItems: 'center' }}>
            <input type="checkbox" checked={attestedOnly} onChange={e => { setAttestedOnly(e.target.checked); setPage(1) }} /> In the Bible corpus
          </label>
          <label style={{ ...muted, display: 'flex', gap: '4px', alignItems: 'center' }}>
            <input type="checkbox" checked={dupesOnly} onChange={e => { setDupesOnly(e.target.checked); setPage(1) }} /> Has similar words
          </label>
        </div>

        {message && (
          <div role="status" style={{ marginTop: '12px', padding: '10px 12px', borderRadius: '8px', fontSize: '13px', background: message.type === 'success' ? 'rgba(22,163,74,0.12)' : 'rgba(220,38,38,0.12)', color: message.type === 'success' ? '#15803d' : '#b91c1c' }}>
            {message.text}
          </div>
        )}
        {error && <p style={{ color: '#b91c1c', fontSize: '13px' }}>{error}</p>}

        <div style={{ marginTop: '14px', overflowX: 'auto' }}>
          <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '13px' }}>
            <thead>
              <tr style={{ textAlign: 'left', borderBottom: '2px solid var(--border-color)', color: 'var(--text-secondary)' }}>
                <th style={{ padding: '8px 6px' }}>Word</th>
                <th style={{ padding: '8px 6px', textAlign: 'right' }}>Times</th>
                <th style={{ padding: '8px 6px' }}>Found in</th>
                <th style={{ padding: '8px 6px' }}>Bible</th>
                <th style={{ padding: '8px 6px' }}>Similar words</th>
                <th style={{ padding: '8px 6px' }}>Status</th>
                <th style={{ padding: '8px 6px' }} />
              </tr>
            </thead>
            <tbody>
              {loading && items.length === 0 && (
                <tr><td colSpan={7} style={{ padding: '16px', ...muted }}>Loading…</td></tr>
              )}
              {!loading && items.length === 0 && (
                <tr><td colSpan={7} style={{ padding: '16px', ...muted }}>No words here. Use “Scan archive entries” to look for words that are not in the lexicon.</td></tr>
              )}
              {items.map(i => {
                const sources = Array.from(new Set(i.contexts.map(c => c.sourceTitle)))
                const isOpen = openId === i.id
                return (
                  <Fragment key={i.id}>
                    <tr style={{ borderBottom: '1px solid var(--border-color)', background: isOpen ? 'var(--bg-primary, transparent)' : undefined }}>
                      <td style={{ padding: '8px 6px', fontWeight: 700 }}>{i.word}</td>
                      <td style={{ padding: '8px 6px', textAlign: 'right' }}>{i.occurrences}</td>
                      <td style={{ padding: '8px 6px', color: 'var(--text-secondary)', maxWidth: '260px' }}>
                        {sources.slice(0, 2).join(', ')}{sources.length > 2 ? ` +${sources.length - 2}` : ''}
                      </td>
                      <td style={{ padding: '8px 6px' }}>{i.bibleAttested ? 'Yes' : '—'}</td>
                      <td style={{ padding: '8px 6px', color: 'var(--text-secondary)' }}>
                        {i.possibleDuplicates.length ? i.possibleDuplicates.slice(0, 3).map(d => d.form).join(', ') : '—'}
                      </td>
                      <td style={{ padding: '8px 6px', fontSize: '12px', fontWeight: 700 }}>{i.status}</td>
                      <td style={{ padding: '8px 6px', textAlign: 'right' }}>
                        <button type="button" style={ghost} onClick={() => open(i)} aria-expanded={isOpen}>
                          {isOpen ? 'Close' : i.status === 'PENDING' ? 'Review' : 'Details'}
                        </button>
                      </td>
                    </tr>
                    {isOpen && draft && (
                      <tr style={{ borderBottom: '1px solid var(--border-color)' }}>
                        <td colSpan={7} style={{ padding: '14px 6px 18px' }}>
                          <div style={{ display: 'grid', gridTemplateColumns: 'minmax(260px, 1fr) minmax(300px, 1.3fr)', gap: '20px' }}>
                            <div>
                              <h4 style={{ margin: '0 0 6px', fontSize: '13px' }}>Where it occurs</h4>
                              {i.contexts.length === 0 && <p style={muted}>No current occurrences (the text was edited after the scan).</p>}
                              {i.contexts.map((c, k) => (
                                <div key={k} style={{ marginBottom: '8px', fontSize: '12px' }}>
                                  <div style={{ fontWeight: 700, color: 'var(--text-secondary)' }}>{c.sourceType === 'IMPORT' ? <>Listed in: {c.sourceTitle}</> : <>{c.sourceTitle} · {c.count}×</>}</div>
                                  <div style={{ fontStyle: 'italic' }}>{c.line}</div>
                                </div>
                              ))}
                              <h4 style={{ margin: '14px 0 6px', fontSize: '13px' }}>Possible duplicates (hints only)</h4>
                              {i.possibleDuplicates.length === 0 ? (
                                <p style={muted}>No similar word found in the lexicon or the queue.</p>
                              ) : (
                                <ul style={{ margin: 0, paddingLeft: '18px', fontSize: '12px' }}>
                                  {i.possibleDuplicates.map((d, k) => (
                                    <li key={k}>
                                      <b>{d.form}</b> {d.gloss ? `“${d.gloss}” ` : ''}— {REASON_LABEL[d.reason]}, similarity {Math.round(d.similarity * 100)}%
                                      {d.lexiconId ? ' (in lexicon)' : d.pendingId ? ' (also pending)' : ''}
                                    </li>
                                  ))}
                                </ul>
                              )}
                              {i.status !== 'PENDING' && (
                                <p style={{ ...muted, marginTop: '12px' }}>
                                  {i.status === 'APPROVED' ? 'Approved' : 'Rejected'} by {i.reviewedBy || '—'} on {i.reviewedAt ? new Date(i.reviewedAt).toLocaleString() : '—'}
                                  {i.reviewNotes ? ` — ${i.reviewNotes}` : ''}
                                </p>
                              )}
                            </div>
                            {i.status === 'PENDING' ? (
                              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px' }}>
                                <div><span style={label}>Manobo spelling</span><input style={input} value={draft.manobo} onChange={set('manobo')} /></div>
                                <div><span style={label}>Part of speech</span><input style={input} value={draft.partOfSpeech} onChange={set('partOfSpeech')} placeholder="NOUN, VERB…" /></div>
                                <div><span style={label}>English</span><input style={input} value={draft.english} onChange={set('english')} /></div>
                                <div><span style={label}>Bisaya</span><input style={input} value={draft.bisaya} onChange={set('bisaya')} /></div>
                                <div style={{ gridColumn: '1 / -1' }}><span style={label}>Definition</span><input style={input} value={draft.definition} onChange={set('definition')} /></div>
                                <div><span style={label}>Dialect / place</span><input style={input} value={draft.dialect} onChange={set('dialect')} /></div>
                                <div><span style={label}>Example sentence (from the archive)</span><input style={input} value={draft.exampleSentence} onChange={set('exampleSentence')} /></div>
                                <div style={{ gridColumn: '1 / -1' }}><span style={label}>Review notes / source of the meaning</span><textarea style={{ ...input, minHeight: '54px' }} value={draft.notes} onChange={set('notes')} placeholder="e.g. confirmed with a native speaker, dictionary page…" /></div>
                                {conflict && (
                                  <div style={{ gridColumn: '1 / -1', fontSize: '12px', padding: '10px', borderRadius: '8px', background: 'rgba(234,179,8,0.14)' }}>
                                    Already in the lexicon: {conflict.map(c => `${c.manobo} (${[c.english, c.bisaya].filter(Boolean).join(' / ') || 'no gloss'})`).join('; ')}.
                                    <label style={{ display: 'flex', gap: '6px', alignItems: 'center', marginTop: '6px' }}>
                                      <input type="checkbox" checked={draft.allowExistingForm} onChange={e => setDraft(d => (d ? { ...d, allowExistingForm: e.target.checked } : d))} />
                                      This is a different meaning of the same spelling — add it as a separate entry
                                    </label>
                                  </div>
                                )}
                                <div style={{ gridColumn: '1 / -1', display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                                  <button type="button" style={{ ...btn, opacity: busy ? 0.6 : 1 }} disabled={busy} onClick={() => approve(i)}>Approve into lexicon</button>
                                  <button type="button" style={ghost} disabled={busy} onClick={() => saveDraft(i)}>Save draft</button>
                                  <button type="button" style={{ ...ghost, color: '#b91c1c' }} disabled={busy} onClick={() => reject(i)}>Reject</button>
                                </div>
                                <p style={{ ...muted, gridColumn: '1 / -1', margin: 0 }}>Approval needs an English or Bisaya translation, or a definition.</p>
                              </div>
                            ) : (
                              <div style={{ fontSize: '13px' }}>
                                <div><b>English:</b> {i.proposedEnglish || '—'}</div>
                                <div><b>Bisaya:</b> {i.proposedBisaya || '—'}</div>
                                <div><b>Definition:</b> {i.proposedDefinition || '—'}</div>
                                <div><b>Part of speech:</b> {i.proposedPos || '—'}</div>
                              </div>
                            )}
                          </div>
                        </td>
                      </tr>
                    )}
                  </Fragment>
                )
              })}
            </tbody>
          </table>
        </div>

        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: '12px', ...muted }}>
          <span>{loading ? 'Loading…' : `${total} words · page ${page} of ${pages}`}</span>
          <div style={{ display: 'flex', gap: '6px' }}>
            <button type="button" style={ghost} disabled={page <= 1} onClick={() => setPage(p => Math.max(1, p - 1))}>Previous</button>
            <button type="button" style={ghost} disabled={page >= pages} onClick={() => setPage(p => Math.min(pages, p + 1))}>Next</button>
          </div>
        </div>
      </div>
    </div>
  )
}
