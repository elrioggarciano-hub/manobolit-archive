'use client'

// Read-only history of saved evaluation runs (EvaluationRun / EvaluationResult). Every figure shown is
// read from rows written by the evaluation scripts (npm run eval:nested, …); nothing here computes,
// rounds into a claim, or edits a metric. Selecting a run shows, per system, the confusion matrix,
// per-class precision/recall/F1 and the prediction made for every test entry.

import { Fragment, useCallback, useEffect, useState } from 'react'

interface ResultSummary { id: string; system: string; accuracy: number; macroPrecision: number; macroRecall: number; macroF1: number; weightedF1: number | null; coverage: number | null; accuracyOnAnswered: number | null }
interface Run {
  id: string
  task: string
  protocol: string
  modelVersion: string | null
  trainSize: number
  testSize: number
  config: any
  notes: string | null
  triggeredBy: string
  durationMs: number | null
  createdAt: string
  datasetVersion: { id: string; fingerprint: string; size: number; labelCounts: Record<string, number> | null; description: string } | null
  results: ResultSummary[]
}
interface ResultDetail extends ResultSummary {
  labels: string[]
  confusionMatrix: { labels: string[]; columns: string[]; matrix: number[][] } | number[][]
  perClass: Record<string, { precision: number; recall: number; f1: number; support: number }>
  predictions: { id: string; title?: string; trueLabel: string; predicted: string; score: number | null }[] | null
}

const card: React.CSSProperties = { background: 'var(--bg-surface)', border: '1px solid var(--border-color)', borderRadius: '14px', padding: '20px', minWidth: 0 }
const input: React.CSSProperties = { padding: '8px 10px', borderRadius: '8px', border: '1px solid var(--border-color)', background: 'var(--bg-primary, transparent)', color: 'var(--text-primary)', fontSize: '13px' }
const ghost: React.CSSProperties = { padding: '6px 12px', borderRadius: '6px', border: '1px solid var(--border-color)', background: 'transparent', color: 'var(--text-secondary)', fontWeight: 600, fontSize: '12px', cursor: 'pointer' }
const muted: React.CSSProperties = { fontSize: '12px', color: 'var(--text-muted, var(--text-secondary))' }
const th: React.CSSProperties = { textAlign: 'right', padding: '6px 8px', fontSize: '11px', color: 'var(--text-secondary)', fontWeight: 700, whiteSpace: 'nowrap' }
const td: React.CSSProperties = { textAlign: 'right', padding: '6px 8px', fontSize: '12.5px', borderTop: '1px solid var(--border-color)', whiteSpace: 'nowrap' }
const pct = (x: number | null | undefined) => (x === null || x === undefined ? '—' : `${(x * 100).toFixed(1)}%`)
const f3 = (x: number | null | undefined) => (x === null || x === undefined ? '—' : x.toFixed(3))

export default function EvaluationHistory() {
  const [runs, setRuns] = useState<Run[]>([])
  const [protocol, setProtocol] = useState('')
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [openId, setOpenId] = useState<string | null>(null)
  const [detail, setDetail] = useState<{ id: string; results: ResultDetail[] } | null>(null)
  const [system, setSystem] = useState<string>('')

  const load = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      const sp = new URLSearchParams()
      if (protocol) sp.set('protocol', protocol)
      const res = await fetch(`/api/ml/evaluations?${sp}`)
      const data = await res.json()
      if (!res.ok) throw new Error(data.error || 'Failed to load the evaluation history')
      setRuns(data.runs)
    } catch (err: any) {
      setError(err.message)
    } finally {
      setLoading(false)
    }
  }, [protocol])

  useEffect(() => { load() }, [load])

  const open = async (id: string) => {
    if (openId === id) { setOpenId(null); return }
    setOpenId(id)
    setDetail(null)
    try {
      const res = await fetch(`/api/ml/evaluations/${id}`)
      const data = await res.json()
      if (!res.ok) throw new Error(data.error || 'Failed to load the run')
      setDetail({ id, results: data.results })
      setSystem(data.results.find((r: ResultDetail) => r.system === 'HYBRID_NESTED')?.system || data.results[0]?.system || '')
    } catch (err: any) {
      setError(err.message)
    }
  }

  const protocols = ['NESTED_CV', 'LOOCV', 'GROUPED_KFOLD', 'HOLDOUT_TEST']

  return (
    <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr)', gap: '16px' }}>
      <div style={card}>
        <h2 style={{ margin: '0 0 6px', fontSize: '18px' }}>Evaluation history</h2>
        <p style={{ ...muted, margin: '0 0 12px', lineHeight: 1.6 }}>
          Saved runs of the evaluation scripts. Figures are read from the database exactly as the scripts computed them; none is entered
          by hand. A run on the archive&apos;s own verified entries is a development estimate, not an independent test — only a
          HOLDOUT_TEST run on labelled pieces kept out of all development is.
        </p>
        <div style={{ display: 'flex', gap: '8px', alignItems: 'center', flexWrap: 'wrap' }}>
          <label style={muted} htmlFor="eval-protocol">Protocol</label>
          <select id="eval-protocol" value={protocol} onChange={e => setProtocol(e.target.value)} style={input}>
            <option value="">All</option>
            {protocols.map(p => <option key={p} value={p}>{p}</option>)}
          </select>
          <button type="button" style={ghost} onClick={load}>Refresh</button>
          <span style={muted}>{loading ? 'Loading…' : `${runs.length} run${runs.length === 1 ? '' : 's'}`}</span>
        </div>
        {error && <div role="alert" style={{ marginTop: '10px', color: '#ef4444', fontSize: '13px' }}>{error}</div>}
      </div>

      {!loading && runs.length === 0 && !error && (
        <div style={{ ...card, ...muted }}>No evaluation runs saved yet. Run <code>npm run eval:nested</code> to create one.</div>
      )}

      {runs.map(run => (
        <div key={run.id} style={card}>
          <div style={{ display: 'flex', justifyContent: 'space-between', gap: '12px', flexWrap: 'wrap', alignItems: 'baseline' }}>
            <div>
              <div style={{ fontWeight: 800, fontSize: '14px' }}>
                {run.task} · {run.protocol}
                {run.config?.rulesProfile && <span style={{ fontWeight: 600, color: 'var(--text-secondary)' }}> · rules: {run.config.rulesProfile}</span>}
              </div>
              <div style={muted}>
                <span title={run.id}>Run {run.id.slice(-8)}</span> · model {run.modelVersion || 'not recorded'} · {new Date(run.createdAt).toLocaleString()} · {run.triggeredBy} · train {run.trainSize} / test {run.testSize} per fold
                {run.datasetVersion && <> · dataset {run.datasetVersion.size} entries (<span title={run.datasetVersion.fingerprint}>{run.datasetVersion.fingerprint.slice(0, 10)}</span>)</>}
                {run.durationMs != null && <> · {(run.durationMs / 1000).toFixed(1)} s</>}
              </div>
              {run.config?.note && <div style={{ ...muted, marginTop: '2px' }}>{run.config.note}</div>}
              {run.notes && <div style={{ ...muted, marginTop: '2px', fontStyle: 'italic' }}>{run.notes}</div>}
            </div>
            <button type="button" style={ghost} onClick={() => open(run.id)} aria-expanded={openId === run.id}>
              {openId === run.id ? 'Hide details' : 'Confusion matrix & predictions'}
            </button>
          </div>

          <div style={{ overflowX: 'auto', marginTop: '10px' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse' }}>
              <thead>
                <tr>
                  <th style={{ ...th, textAlign: 'left' }}>System</th>
                  <th style={th}>Accuracy</th>
                  <th style={th}>Macro P</th>
                  <th style={th}>Macro R</th>
                  <th style={th}>Macro F1</th>
                  <th style={th}>Weighted F1</th>
                  <th style={th}>Coverage</th>
                  <th style={th}>Acc. on answered</th>
                </tr>
              </thead>
              <tbody>
                {run.results.map(r => (
                  <tr key={r.id}>
                    <td style={{ ...td, textAlign: 'left', fontWeight: 600 }}>{r.system}</td>
                    <td style={td}>{pct(r.accuracy)}</td>
                    <td style={td}>{f3(r.macroPrecision)}</td>
                    <td style={td}>{f3(r.macroRecall)}</td>
                    <td style={td}>{f3(r.macroF1)}</td>
                    <td style={td}>{f3(r.weightedF1)}</td>
                    <td style={td}>{pct(r.coverage)}</td>
                    <td style={td}>{pct(r.accuracyOnAnswered)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div style={{ ...muted, marginTop: '6px', lineHeight: 1.6 }}>
            Accuracy counts an abstention (UNCLASSIFIED) as an error; coverage is the share of entries answered.
            Averaging: <b>macro</b> = unweighted mean over the verified genres (every genre counts equally);
            <b> weighted</b> = mean weighted by the number of entries of each genre. P = precision, R = recall.
          </div>
          <MetricBars results={run.results} />

          {openId === run.id && (
            <div style={{ marginTop: '14px' }}>
              {!detail || detail.id !== run.id ? (
                <div style={muted}>Loading…</div>
              ) : (
                <RunDetail results={detail.results} system={system} setSystem={setSystem} />
              )}
            </div>
          )}
        </div>
      ))}
    </div>
  )
}

function RunDetail({ results, system, setSystem }: { results: ResultDetail[]; system: string; setSystem: (s: string) => void }) {
  const r = results.find(x => x.system === system) || results[0]
  if (!r) return null
  // older rows stored a bare matrix; current rows store { rows, columns, matrix }
  const cm = Array.isArray(r.confusionMatrix) ? { labels: r.labels, columns: r.labels, matrix: r.confusionMatrix } : r.confusionMatrix
  const max = Math.max(1, ...cm.matrix.flat())
  const wrong = (r.predictions || []).filter(p => p.predicted !== p.trueLabel)
  return (
    <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr)', gap: '14px' }}>
      <div style={{ display: 'flex', gap: '8px', alignItems: 'center', flexWrap: 'wrap' }}>
        <label style={muted} htmlFor="eval-system">System</label>
        <select id="eval-system" value={r.system} onChange={e => setSystem(e.target.value)} style={input}>
          {results.map(x => <option key={x.id} value={x.system}>{x.system}</option>)}
        </select>
      </div>

      <div>
        <div style={{ fontWeight: 700, fontSize: '13px', marginBottom: '6px' }}>Confusion matrix (rows = verified genre, columns = prediction)</div>
        <div style={{ overflowX: 'auto' }}>
          <table style={{ borderCollapse: 'collapse' }} aria-label="Confusion matrix">
            <thead>
              <tr>
                <th style={{ ...th, textAlign: 'left' }}>true \ predicted</th>
                {cm.columns.map(c => <th key={c} style={th}>{c}</th>)}
              </tr>
            </thead>
            <tbody>
              {cm.labels.map((row, i) => (
                <tr key={row}>
                  <td style={{ ...td, textAlign: 'left', fontWeight: 600 }}>{row}</td>
                  {cm.matrix[i].map((n, j) => {
                    const diag = cm.columns[j] === row
                    const a = n / max
                    return (
                      <td key={j} style={{ ...td, textAlign: 'center', minWidth: '48px', fontWeight: n ? 700 : 400, background: n ? (diag ? `rgba(34,197,94,${0.15 + 0.5 * a})` : `rgba(239,68,68,${0.15 + 0.5 * a})`) : undefined }}>
                        {n}
                      </td>
                    )
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      <div>
        <div style={{ fontWeight: 700, fontSize: '13px', marginBottom: '6px' }}>Per genre</div>
        <table style={{ borderCollapse: 'collapse' }}>
          <thead>
            <tr><th style={{ ...th, textAlign: 'left' }}>Genre</th><th style={th}>Precision</th><th style={th}>Recall</th><th style={th}>F1</th><th style={th}>Support</th></tr>
          </thead>
          <tbody>
            {Object.entries(r.perClass).map(([g, m]) => (
              <tr key={g}><td style={{ ...td, textAlign: 'left' }}>{g}</td><td style={td}>{f3(m.precision)}</td><td style={td}>{f3(m.recall)}</td><td style={td}>{f3(m.f1)}</td><td style={td}>{m.support}</td></tr>
            ))}
          </tbody>
        </table>
      </div>

      {r.predictions && (
        <div>
          <div style={{ fontWeight: 700, fontSize: '13px', marginBottom: '6px' }}>
            Predictions ({r.predictions.length - wrong.length} correct, {wrong.filter(p => p.predicted !== 'UNCLASSIFIED').length} wrong, {wrong.filter(p => p.predicted === 'UNCLASSIFIED').length} abstained)
          </div>
          <div style={{ overflowX: 'auto', maxHeight: '360px', overflowY: 'auto' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse' }}>
              <thead>
                <tr><th style={{ ...th, textAlign: 'left' }}>Entry</th><th style={th}>Verified</th><th style={th}>Predicted</th><th style={th}>Score</th></tr>
              </thead>
              <tbody>
                {r.predictions.map(p => {
                  const okp = p.predicted === p.trueLabel
                  return (
                    <Fragment key={p.id}>
                      <tr>
                        <td style={{ ...td, textAlign: 'left', whiteSpace: 'normal' }}>{p.title || p.id}</td>
                        <td style={td}>{p.trueLabel}</td>
                        <td style={{ ...td, color: okp ? '#22c55e' : p.predicted === 'UNCLASSIFIED' ? '#f59e0b' : '#ef4444', fontWeight: 700 }}>{p.predicted}</td>
                        <td style={td}>{pct(p.score)}</td>
                      </tr>
                    </Fragment>
                  )
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  )
}

// Bar chart of the stored accuracy and macro F1 of every system in a run (values as saved, not recomputed).
function MetricBars({ results }: { results: ResultSummary[] }) {
  if (!results.length) return null
  const series = [
    { key: 'accuracy' as const, label: 'Accuracy', color: '#0ea5e9' },
    { key: 'macroF1' as const, label: 'Macro F1', color: '#8b5cf6' },
  ]
  return (
    <figure style={{ margin: '12px 0 0' }} aria-label="Accuracy and macro F1 per system">
      <div style={{ display: 'grid', gap: '6px' }}>
        {results.map(r => (
          <div key={r.id} style={{ display: 'grid', gridTemplateColumns: 'minmax(120px, 220px) 1fr', gap: '10px', alignItems: 'center' }}>
            <span style={{ fontSize: '12px', fontWeight: 600, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }} title={r.system}>{r.system}</span>
            <div style={{ display: 'grid', gap: '2px' }}>
              {series.map(sr => {
                const v = r[sr.key]
                return (
                  <div key={sr.key} style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                    <div style={{ flex: 1, height: '9px', background: 'var(--bg-input, rgba(148,163,184,0.15))', borderRadius: '2px', position: 'relative' }}>
                      <div style={{ position: 'absolute', inset: 0, width: `${Math.max(0, Math.min(1, v)) * 100}%`, background: sr.color, borderRadius: '2px' }} />
                    </div>
                    <span style={{ fontSize: '11px', width: '46px', textAlign: 'right', fontVariantNumeric: 'tabular-nums' }}>{sr.key === 'accuracy' ? pct(v) : f3(v)}</span>
                  </div>
                )
              })}
            </div>
          </div>
        ))}
      </div>
      <figcaption style={{ ...muted, display: 'flex', gap: '14px', marginTop: '6px', flexWrap: 'wrap' }}>
        {series.map(sr => <span key={sr.key}><span style={{ display: 'inline-block', width: 10, height: 10, background: sr.color, marginRight: 5, verticalAlign: 'middle' }} />{sr.label}</span>)}
        <span>Scale 0 to 1 (100%).</span>
      </figcaption>
    </figure>
  )
}
