'use client'

// Read-only view of the AuditLog table: who changed what, when, with the before/after values.

import { Fragment, useCallback, useEffect, useState } from 'react'

interface Row {
  id: string
  action: string
  entityType: string
  entityId: string | null
  actor: string
  summary: string
  before: string | null
  after: string | null
  createdAt: string
}

const ACTIONS = ['CREATE', 'UPDATE', 'DELETE', 'VERIFY', 'APPROVE', 'REJECT', 'SCAN', 'RETRAIN', 'IMPORT', 'ACTIVATE']
const PAGE_SIZE = 50

const card: React.CSSProperties = { background: 'var(--bg-surface)', border: '1px solid var(--border-color)', borderRadius: '14px', padding: '20px' }
const input: React.CSSProperties = {
  padding: '8px 10px', borderRadius: '8px', border: '1px solid var(--border-color)',
  background: 'var(--bg-primary, transparent)', color: 'var(--text-primary)', fontSize: '13px',
}
const ghost: React.CSSProperties = { padding: '6px 12px', borderRadius: '6px', border: '1px solid var(--border-color)', background: 'transparent', color: 'var(--text-secondary)', fontWeight: 600, fontSize: '12px', cursor: 'pointer' }
const muted: React.CSSProperties = { fontSize: '12px', color: 'var(--text-muted, var(--text-secondary))' }
const pre: React.CSSProperties = { margin: 0, fontSize: '11px', whiteSpace: 'pre-wrap', wordBreak: 'break-word', maxHeight: '280px', overflow: 'auto', background: 'var(--bg-primary, transparent)', border: '1px solid var(--border-color)', borderRadius: '8px', padding: '8px' }

const pretty = (s: string | null) => {
  if (!s) return '—'
  try { return JSON.stringify(JSON.parse(s), null, 2) } catch { return s }
}

export default function AuditLogViewer() {
  const [rows, setRows] = useState<Row[]>([])
  const [total, setTotal] = useState(0)
  const [types, setTypes] = useState<{ entityType: string; count: number }[]>([])
  const [entityType, setEntityType] = useState('')
  const [action, setAction] = useState('')
  const [page, setPage] = useState(1)
  const [openId, setOpenId] = useState<string | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const load = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      const sp = new URLSearchParams({ page: String(page), pageSize: String(PAGE_SIZE) })
      if (entityType) sp.set('entityType', entityType)
      if (action) sp.set('action', action)
      const res = await fetch(`/api/ml/audit?${sp}`)
      const data = await res.json()
      if (!res.ok) throw new Error(data.error || 'Failed to load the audit log')
      setRows(data.rows)
      setTotal(data.total)
      setTypes(data.entityTypes)
    } catch (err: any) {
      setError(err.message)
    } finally {
      setLoading(false)
    }
  }, [page, entityType, action])

  useEffect(() => { load() }, [load])
  const pages = Math.max(1, Math.ceil(total / PAGE_SIZE))

  return (
    <div style={{ ...card, marginBottom: '28px' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: '12px' }}>
        <div>
          <h2 style={{ margin: '0 0 4px', fontSize: '18px', color: 'var(--text-primary)' }}>Audit log</h2>
          <p style={{ ...muted, margin: 0 }}>Every administrator change to entries, lexicon, rules, locations, training data and models, newest first.</p>
        </div>
        <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
          <select style={input} value={entityType} onChange={e => { setEntityType(e.target.value); setPage(1) }} aria-label="Filter by record type">
            <option value="">All record types</option>
            {types.map(t => <option key={t.entityType} value={t.entityType}>{t.entityType} ({t.count})</option>)}
          </select>
          <select style={input} value={action} onChange={e => { setAction(e.target.value); setPage(1) }} aria-label="Filter by action">
            <option value="">All actions</option>
            {ACTIONS.map(a => <option key={a} value={a}>{a}</option>)}
          </select>
          <button type="button" style={ghost} onClick={load}>Refresh</button>
        </div>
      </div>

      {error && <p style={{ color: '#b91c1c', fontSize: '13px' }}>{error}</p>}

      <div style={{ marginTop: '14px', overflowX: 'auto' }}>
        <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '13px' }}>
          <thead>
            <tr style={{ textAlign: 'left', borderBottom: '2px solid var(--border-color)', color: 'var(--text-secondary)' }}>
              <th style={{ padding: '8px 6px' }}>When</th>
              <th style={{ padding: '8px 6px' }}>Action</th>
              <th style={{ padding: '8px 6px' }}>Record</th>
              <th style={{ padding: '8px 6px' }}>What changed</th>
              <th style={{ padding: '8px 6px' }}>By</th>
              <th style={{ padding: '8px 6px' }} />
            </tr>
          </thead>
          <tbody>
            {!loading && rows.length === 0 && (
              <tr><td colSpan={6} style={{ padding: '16px', ...muted }}>No changes recorded{entityType || action ? ' for this filter' : ' yet'}.</td></tr>
            )}
            {loading && rows.length === 0 && <tr><td colSpan={6} style={{ padding: '16px', ...muted }}>Loading…</td></tr>}
            {rows.map(r => (
              <Fragment key={r.id}>
                <tr style={{ borderBottom: '1px solid var(--border-color)' }}>
                  <td style={{ padding: '8px 6px', whiteSpace: 'nowrap', ...muted }}>{new Date(r.createdAt).toLocaleString()}</td>
                  <td style={{ padding: '8px 6px', fontWeight: 700, fontSize: '12px' }}>{r.action}</td>
                  <td style={{ padding: '8px 6px', color: 'var(--text-secondary)' }}>{r.entityType}</td>
                  <td style={{ padding: '8px 6px' }}>{r.summary}</td>
                  <td style={{ padding: '8px 6px', ...muted }}>{r.actor}</td>
                  <td style={{ padding: '8px 6px', textAlign: 'right' }}>
                    {(r.before || r.after) && (
                      <button type="button" style={ghost} aria-expanded={openId === r.id} onClick={() => setOpenId(openId === r.id ? null : r.id)}>
                        {openId === r.id ? 'Hide' : 'Before / after'}
                      </button>
                    )}
                  </td>
                </tr>
                {openId === r.id && (
                  <tr style={{ borderBottom: '1px solid var(--border-color)' }}>
                    <td colSpan={6} style={{ padding: '10px 6px 16px' }}>
                      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px' }}>
                        <div><div style={{ ...muted, fontWeight: 700, marginBottom: '4px' }}>Before</div><pre style={pre}>{pretty(r.before)}</pre></div>
                        <div><div style={{ ...muted, fontWeight: 700, marginBottom: '4px' }}>After</div><pre style={pre}>{pretty(r.after)}</pre></div>
                      </div>
                      {r.entityId && <div style={{ ...muted, marginTop: '6px' }}>Record id: {r.entityId}</div>}
                    </td>
                  </tr>
                )}
              </Fragment>
            ))}
          </tbody>
        </table>
      </div>

      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: '12px', ...muted }}>
        <span>{loading ? 'Loading…' : `${total} changes · page ${page} of ${pages}`}</span>
        <div style={{ display: 'flex', gap: '6px' }}>
          <button type="button" style={ghost} disabled={page <= 1} onClick={() => setPage(p => Math.max(1, p - 1))}>Previous</button>
          <button type="button" style={ghost} disabled={page >= pages} onClick={() => setPage(p => Math.min(pages, p + 1))}>Next</button>
        </div>
      </div>
    </div>
  )
}
