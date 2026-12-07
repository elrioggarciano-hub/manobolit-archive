'use client'

// Keyword repository (RuleTerm table): every term of every genre/theme rule with its language,
// provenance and citation, which rule profiles use it, and where it occurs in the verified archive.
// Terms themselves are added/removed on their rule (Classification Rules, above); here only the
// metadata is edited. Archive counts and exclusion status are computed by the server at read time.

import { Fragment, useCallback, useEffect, useMemo, useState } from 'react'

interface Term {
  id: string
  ruleId: string
  ruleType: 'GENRE' | 'THEME'
  value: string
  term: string
  termType: 'keyword' | 'phrase' | 'context'
  language: string
  languageBasis: string | null
  provenance: string
  citation: string | null
  notes: string | null
  inRule: boolean
  exclusion: 'LABEL_TERM' | 'CORPUS_TUNED' | 'STRICT_ONLY' | null
  activeIn: { full: boolean; frameworkOnly: boolean; frameworkStrict: boolean }
  archive: { entries: number; inTranscription: number; inTranslation: number; genres: Record<string, number>; onlyOwnGenre: boolean }
}

const LANGUAGES = ['MANOBO', 'ENGLISH', 'BISAYA', 'UNSPECIFIED']
const PROVENANCE = ['FRAMEWORK_LITERATURE', 'DISCOVERED_FROM_ENTRIES', 'ADMIN_ADDED', 'NOT_RECORDED']
const PROVENANCE_LABEL: Record<string, string> = {
  FRAMEWORK_LITERATURE: 'From the framework literature',
  DISCOVERED_FROM_ENTRIES: 'Discovered from archive entries',
  ADMIN_ADDED: 'Added by an administrator',
  NOT_RECORDED: 'Not recorded',
}
const EXCLUSION_LABEL: Record<string, string> = {
  LABEL_TERM: 'Genre name / label term — excluded from framework profiles',
  CORPUS_TUNED: 'Tuned to one archive entry — excluded from framework profiles',
  STRICT_ONLY: 'Excluded by the strict profile only',
}
const PAGE = 50

const card: React.CSSProperties = { background: 'var(--bg-surface)', border: '1px solid var(--border-color)', borderRadius: '14px', padding: '20px', marginTop: '16px' }
const input: React.CSSProperties = { padding: '7px 9px', borderRadius: '8px', border: '1px solid var(--border-color)', background: 'var(--bg-primary, transparent)', color: 'var(--text-primary)', fontSize: '12.5px' }
const ghost: React.CSSProperties = { padding: '6px 12px', borderRadius: '6px', border: '1px solid var(--border-color)', background: 'transparent', color: 'var(--text-secondary)', fontWeight: 600, fontSize: '12px', cursor: 'pointer' }
const muted: React.CSSProperties = { fontSize: '12px', color: 'var(--text-muted, var(--text-secondary))' }
const th: React.CSSProperties = { textAlign: 'left', padding: '6px 8px', fontSize: '11px', color: 'var(--text-secondary)', fontWeight: 700, whiteSpace: 'nowrap' }
const td: React.CSSProperties = { padding: '6px 8px', fontSize: '12.5px', borderTop: '1px solid var(--border-color)', verticalAlign: 'top' }
const chip = (color: string): React.CSSProperties => ({ display: 'inline-block', fontSize: '10.5px', fontWeight: 700, padding: '1px 6px', borderRadius: '4px', border: `1px solid ${color}`, color: `color-mix(in srgb, ${color} 55%, var(--text-primary))`, whiteSpace: 'nowrap' })

export default function KeywordRepository() {
  const [terms, setTerms] = useState<Term[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [message, setMessage] = useState<string | null>(null)
  const [q, setQ] = useState('')
  const [ruleType, setRuleType] = useState('GENRE')
  const [value, setValue] = useState('')
  const [language, setLanguage] = useState('')
  const [provenance, setProvenance] = useState('')
  const [status, setStatus] = useState('')
  const [ownGenreOnly, setOwnGenreOnly] = useState(false)
  const [showRetired, setShowRetired] = useState(false)
  const [page, setPage] = useState(1)
  const [openId, setOpenId] = useState<string | null>(null)
  const [draft, setDraft] = useState<{ citation: string; notes: string }>({ citation: '', notes: '' })
  const [busy, setBusy] = useState<string | null>(null)

  const load = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      const res = await fetch('/api/ml/rules/terms')
      const data = await res.json()
      if (!res.ok) throw new Error(data.error || 'Failed to load the keyword repository')
      setTerms(data.terms)
    } catch (err: any) {
      setError(err.message)
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => { load() }, [load])
  useEffect(() => { setPage(1) }, [q, ruleType, value, language, provenance, status, ownGenreOnly, showRetired])

  const values = useMemo(() => Array.from(new Set(terms.filter(t => !ruleType || t.ruleType === ruleType).map(t => t.value))).sort(), [terms, ruleType])

  const filtered = useMemo(() => {
    const needle = q.trim().toLowerCase()
    return terms.filter(t =>
      (showRetired || t.inRule) &&
      (!ruleType || t.ruleType === ruleType) &&
      (!value || t.value === value) &&
      (!language || t.language === language) &&
      (!provenance || t.provenance === provenance) &&
      (!status ||
        (status === 'PRODUCTION' && t.activeIn.frameworkOnly) ||
        (status === 'EXCLUDED' && !t.activeIn.frameworkOnly) ||
        (status === 'STRICT' && t.activeIn.frameworkStrict)) &&
      (!ownGenreOnly || t.archive.onlyOwnGenre) &&
      (!needle || t.term.toLowerCase().includes(needle) || (t.notes || '').toLowerCase().includes(needle))
    )
  }, [terms, q, ruleType, value, language, provenance, status, ownGenreOnly, showRetired])

  const stats = useMemo(() => {
    const live = terms.filter(t => t.inRule)
    const count = (f: (t: Term) => boolean) => live.filter(f).length
    return {
      total: live.length,
      genre: count(t => t.ruleType === 'GENRE'),
      theme: count(t => t.ruleType === 'THEME'),
      lang: Object.fromEntries(LANGUAGES.map(l => [l, count(t => t.language === l)])),
      prov: Object.fromEntries(PROVENANCE.map(p => [p, count(t => t.provenance === p)])),
      production: count(t => t.ruleType === 'GENRE' && t.activeIn.frameworkOnly),
      ownGenreInProduction: count(t => t.archive.onlyOwnGenre && t.activeIn.frameworkOnly),
      ownGenreInStrict: count(t => t.archive.onlyOwnGenre && t.activeIn.frameworkStrict),
      retired: terms.length - live.length,
    }
  }, [terms])

  const patch = async (t: Term, body: Record<string, unknown>) => {
    setBusy(t.id)
    setMessage(null)
    try {
      const res = await fetch(`/api/ml/rules/terms/${t.id}`, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
      const data = await res.json()
      if (!res.ok) throw new Error(data.error || 'Update failed')
      setTerms(ts => ts.map(x => (x.id === t.id ? { ...x, ...data.term } : x)))
      setMessage(`Saved “${t.term}”.`)
    } catch (err: any) {
      setMessage(`Error: ${err.message}`)
    } finally {
      setBusy(null)
    }
  }

  const sync = async () => {
    setBusy('sync')
    setMessage(null)
    try {
      const res = await fetch('/api/ml/rules/terms', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action: 'sync' }) })
      const data = await res.json()
      if (!res.ok) throw new Error(data.error || 'Sync failed')
      setMessage(`Synchronised: ${data.result.created} new, ${data.result.reactivated} restored, ${data.result.retired} no longer in a rule.`)
      await load()
    } catch (err: any) {
      setMessage(`Error: ${err.message}`)
    } finally {
      setBusy(null)
    }
  }

  const shown = filtered.slice((page - 1) * PAGE, page * PAGE)
  const pages = Math.max(1, Math.ceil(filtered.length / PAGE))

  return (
    <div style={card}>
      <div style={{ display: 'flex', justifyContent: 'space-between', gap: '12px', flexWrap: 'wrap', alignItems: 'baseline' }}>
        <h2 style={{ margin: 0, fontSize: '18px' }}>Keyword repository</h2>
        <button type="button" style={ghost} onClick={sync} disabled={busy === 'sync'}>{busy === 'sync' ? 'Synchronising…' : 'Synchronise with rules'}</button>
      </div>
      <p style={{ ...muted, margin: '6px 0 12px', lineHeight: 1.6 }}>
        Every term of every genre and theme rule. Terms are added or removed on their rule above; here you record the language,
        where the term came from and its citation. “Archive” shows how many verified entries contain the term. A genre term that
        occurs <b>only in entries of its own genre</b> was very likely written from those entries, so it makes the archive-based
        evaluation optimistic.
      </p>

      {!loading && !error && (
        <div style={{ display: 'flex', gap: '18px', flexWrap: 'wrap', marginBottom: '12px', fontSize: '12.5px' }} aria-label="Repository summary">
          <span><b>{stats.total}</b> terms in rules ({stats.genre} genre, {stats.theme} theme){stats.retired ? `; ${stats.retired} removed from their rule (kept as history)` : ''}</span>
          <span>Language: {LANGUAGES.map(l => `${l.toLowerCase()} ${stats.lang[l]}`).join(' · ')}</span>
          <span>Provenance: {PROVENANCE.map(p => `${PROVENANCE_LABEL[p].toLowerCase()} ${stats.prov[p]}`).join(' · ')}</span>
          <span style={{ color: stats.ownGenreInProduction ? 'color-mix(in srgb, #f59e0b 55%, var(--text-primary))' : undefined }}>
            Genre terms used in production: {stats.production}; of these, found only in entries of their own genre: <b>{stats.ownGenreInProduction}</b> (strict profile: {stats.ownGenreInStrict})
          </span>
        </div>
      )}

      <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', alignItems: 'center', marginBottom: '10px' }}>
        <input aria-label="Search terms" placeholder="Search term or note" value={q} onChange={e => setQ(e.target.value)} style={{ ...input, minWidth: '180px' }} />
        <select aria-label="Rule type" value={ruleType} onChange={e => { setRuleType(e.target.value); setValue('') }} style={input}>
          <option value="">Genre and theme</option>
          <option value="GENRE">Genre rules</option>
          <option value="THEME">Theme rules</option>
        </select>
        <select aria-label="Genre or theme" value={value} onChange={e => setValue(e.target.value)} style={input}>
          <option value="">All {ruleType === 'THEME' ? 'themes' : ruleType === 'GENRE' ? 'genres' : 'values'}</option>
          {values.map(v => <option key={v} value={v}>{v}</option>)}
        </select>
        <select aria-label="Language" value={language} onChange={e => setLanguage(e.target.value)} style={input}>
          <option value="">Any language</option>
          {LANGUAGES.map(l => <option key={l} value={l}>{l}</option>)}
        </select>
        <select aria-label="Provenance" value={provenance} onChange={e => setProvenance(e.target.value)} style={input}>
          <option value="">Any provenance</option>
          {PROVENANCE.map(p => <option key={p} value={p}>{PROVENANCE_LABEL[p]}</option>)}
        </select>
        <select aria-label="Profile status" value={status} onChange={e => setStatus(e.target.value)} style={input}>
          <option value="">Any profile status</option>
          <option value="PRODUCTION">Used in production (framework-only)</option>
          <option value="STRICT">Used by the strict profile</option>
          <option value="EXCLUDED">Excluded from production</option>
        </select>
        <label style={{ ...muted, display: 'flex', gap: '4px', alignItems: 'center' }}>
          <input type="checkbox" checked={ownGenreOnly} onChange={e => setOwnGenreOnly(e.target.checked)} /> only in its own genre
        </label>
        <label style={{ ...muted, display: 'flex', gap: '4px', alignItems: 'center' }}>
          <input type="checkbox" checked={showRetired} onChange={e => setShowRetired(e.target.checked)} /> include removed terms
        </label>
      </div>

      {error && <div role="alert" style={{ color: '#ef4444', fontSize: '13px', marginBottom: '8px' }}>{error}</div>}
      {message && <div role="status" style={{ fontSize: '12.5px', marginBottom: '8px', color: message.startsWith('Error') ? '#ef4444' : '#22c55e' }}>{message}</div>}
      <div style={muted}>{loading ? 'Loading…' : `${filtered.length} term${filtered.length === 1 ? '' : 's'} shown`}</div>

      {!loading && filtered.length > 0 && (
        <div style={{ overflowX: 'auto', marginTop: '8px' }}>
          <table style={{ width: '100%', borderCollapse: 'collapse' }}>
            <thead>
              <tr>
                <th style={th}>Term</th>
                <th style={th}>Rule</th>
                <th style={th}>Language</th>
                <th style={th}>Provenance</th>
                <th style={th}>Profiles</th>
                <th style={th}>Archive</th>
                <th style={th}></th>
              </tr>
            </thead>
            <tbody>
              {shown.map(t => (
                <Fragment key={t.id}>
                  <tr style={{ opacity: t.inRule ? 1 : 0.55 }}>
                    <td style={td}>
                      <b>{t.term}</b> <span style={muted}>({t.termType})</span>
                      {!t.inRule && <div style={chip('#a1a1aa')}>removed from rule</div>}
                    </td>
                    <td style={td}>{t.value} <span style={muted}>{t.ruleId}</span></td>
                    <td style={td}>
                      <select aria-label={`Language of ${t.term}`} value={t.language} disabled={busy === t.id} onChange={e => patch(t, { language: e.target.value })} style={input}>
                        {LANGUAGES.map(l => <option key={l} value={l}>{l}</option>)}
                      </select>
                      <div style={{ ...muted, fontSize: '10.5px' }}>{t.languageBasis === 'SET_BY_ADMIN' ? 'set by admin' : t.languageBasis === 'DETECTED_FROM_ARCHIVE' ? 'detected from archive' : 'not determined'}</div>
                    </td>
                    <td style={td}>
                      <select aria-label={`Provenance of ${t.term}`} value={t.provenance} disabled={busy === t.id} onChange={e => patch(t, { provenance: e.target.value })} style={input}>
                        {PROVENANCE.map(p => <option key={p} value={p}>{PROVENANCE_LABEL[p]}</option>)}
                      </select>
                      {t.citation && <div style={{ ...muted, fontSize: '10.5px' }}>📎 {t.citation}</div>}
                    </td>
                    <td style={td}>
                      {t.exclusion ? <span style={chip(t.exclusion === 'STRICT_ONLY' ? '#38bdf8' : '#a1a1aa')} title={EXCLUSION_LABEL[t.exclusion]}>{t.exclusion.replace('_', ' ').toLowerCase()}</span> : null}
                      <div style={{ ...muted, fontSize: '10.5px', marginTop: '2px' }}>
                        production {t.activeIn.frameworkOnly ? '✓' : '✗'} · strict {t.activeIn.frameworkStrict ? '✓' : '✗'}
                      </div>
                    </td>
                    <td style={td}>
                      {t.archive.entries === 0 ? (
                        <span style={muted}>not in any verified entry</span>
                      ) : (
                        <>
                          {t.archive.entries} entr{t.archive.entries === 1 ? 'y' : 'ies'} <span style={muted}>(Manobo {t.archive.inTranscription}, translation {t.archive.inTranslation})</span>
                          <div style={{ ...muted, fontSize: '10.5px' }}>{Object.entries(t.archive.genres).map(([g, n]) => `${g} ${n}`).join(', ')}</div>
                          {t.archive.onlyOwnGenre && <span style={chip('#f59e0b')} title="Every verified entry containing this term has this rule's genre">only in its own genre</span>}
                        </>
                      )}
                    </td>
                    <td style={td}>
                      <button
                        type="button"
                        style={ghost}
                        aria-expanded={openId === t.id}
                        onClick={() => {
                          if (openId === t.id) { setOpenId(null); return }
                          setOpenId(t.id)
                          setDraft({ citation: t.citation || '', notes: t.notes || '' })
                        }}
                      >
                        {openId === t.id ? 'Close' : 'Citation / notes'}
                      </button>
                    </td>
                  </tr>
                  {openId === t.id && (
                    <tr>
                      <td style={td} colSpan={7}>
                        <div style={{ display: 'grid', gap: '6px', maxWidth: '720px' }}>
                          <label style={muted} htmlFor={`cit-${t.id}`}>Citation (author, year, page) — leave empty if unknown</label>
                          <input id={`cit-${t.id}`} value={draft.citation} onChange={e => setDraft(d => ({ ...d, citation: e.target.value }))} style={input} maxLength={1000} />
                          <label style={muted} htmlFor={`notes-${t.id}`}>Notes</label>
                          <textarea id={`notes-${t.id}`} value={draft.notes} onChange={e => setDraft(d => ({ ...d, notes: e.target.value }))} style={{ ...input, minHeight: '60px' }} maxLength={1000} />
                          <div>
                            <button type="button" style={ghost} disabled={busy === t.id} onClick={() => patch(t, { citation: draft.citation, notes: draft.notes })}>
                              {busy === t.id ? 'Saving…' : 'Save'}
                            </button>
                          </div>
                        </div>
                      </td>
                    </tr>
                  )}
                </Fragment>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {pages > 1 && (
        <div style={{ display: 'flex', gap: '8px', alignItems: 'center', marginTop: '10px' }}>
          <button type="button" style={ghost} disabled={page <= 1} onClick={() => setPage(p => p - 1)}>Previous</button>
          <span style={muted}>Page {page} of {pages}</span>
          <button type="button" style={ghost} disabled={page >= pages} onClick={() => setPage(p => p + 1)}>Next</button>
        </div>
      )}
    </div>
  )
}
