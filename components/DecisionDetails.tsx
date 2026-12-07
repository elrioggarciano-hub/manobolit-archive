'use client'

// Transparent view of a classification: the score card (rule score, ML score, weights, final score,
// threshold, abstention reasons), the matched rule terms highlighted in the text, the location with the
// basis it came from, and the evidence behind each theme. Everything shown comes from /api/classify.

import { useState } from 'react'
import { segment, Highlight } from '@/lib/classification/highlight'
import { ABSTENTION_TEXT, FLAG_TEXT, ScoreCard } from '@/lib/classification/decision'
import type { LocationResolution } from '@/lib/classification/location'

interface ThemeExplanation {
  value: string
  confidence: number
  basis: 'RULE' | 'SIMILAR_ENTRIES' | 'RULE_AND_SIMILAR_ENTRIES'
  ruleName?: string
  matchedTerms: string[]
  similarEntries: string[]
  fromThisEntry?: boolean
  corpusDocuments?: number
}

interface Props {
  result: {
    scoreCard?: ScoreCard
    highlights?: Highlight[]
    unlocatedTerms?: { term: string; value: string; ruleType: string }[]
    locationResolution?: LocationResolution
    themeExplanations?: ThemeExplanation[]
  }
  transcription?: string | null
  translation?: string | null
  genreLabel: (code: string) => string
  themeLabel: (code: string) => string
  /** false: always open, without the show/hide button (used inside the full-width report) */
  collapsible?: boolean
}

const PALETTE = ['#f59e0b', '#38bdf8', '#a78bfa', '#34d399', '#f472b6', '#fb7185', '#facc15', '#2dd4bf']
const box: React.CSSProperties = { marginTop: '12px', padding: '12px 14px', background: '#18181b', border: '1px solid #27272a', borderRadius: '6px' }
const head: React.CSSProperties = { fontSize: '10px', fontWeight: 800, color: '#a1a1aa', letterSpacing: '0.06em', marginBottom: '8px' }
const small: React.CSSProperties = { fontSize: '11px', color: '#a1a1aa', lineHeight: 1.5 }
const pct = (x: number) => `${(x * 100).toFixed(1)}%`

const BASIS_LABEL: Record<string, string> = {
  TEXT_MENTION: 'Named in the text',
  RECORDED_METADATA: 'Recorded with the entry',
  SOURCE_DOCUMENT: 'Named in the source citation',
  NOT_IDENTIFIED: 'Not identified',
}

export default function DecisionDetails({ result, transcription, translation, genreLabel, themeLabel, collapsible = true }: Props) {
  const [openState, setOpen] = useState(true)
  const open = !collapsible || openState
  const sc = result.scoreCard
  if (!sc) return null
  const hl = result.highlights || []
  const values = Array.from(new Set(hl.map(h => `${h.ruleType}:${h.value}`)))
  const colorOf = (h: { ruleType: string; value: string }) => PALETTE[values.indexOf(`${h.ruleType}:${h.value}`) % PALETTE.length]
  const labelOf = (h: { ruleType: string; value: string }) => (h.ruleType === 'GENRE' ? genreLabel(h.value) : themeLabel(h.value))

  const renderText = (field: 'transcription' | 'translation', text?: string | null) => {
    if (!text) return null
    const segs = segment(text, hl.filter(h => h.field === field))
    return (
      <div style={{ marginBottom: '8px' }}>
        <div style={{ fontSize: '10px', fontWeight: 800, color: '#a1a1aa', marginBottom: '3px' }}>{field === 'transcription' ? 'MANOBO TEXT' : 'TRANSLATION'}</div>
        <div style={{ fontSize: '12.5px', color: '#e4e4e7', lineHeight: 1.7, whiteSpace: 'pre-wrap', maxHeight: '220px', overflowY: 'auto' }}>
          {segs.map((s, i) =>
            s.hit ? (
              <mark
                key={i}
                title={`${s.hit.ruleType === 'GENRE' ? 'Genre' : 'Theme'} rule: ${labelOf(s.hit)} (${s.hit.termType})`}
                style={{ background: 'transparent', color: '#fff', borderBottom: `2px solid ${colorOf(s.hit)}`, boxShadow: `inset 0 -0.55em 0 ${colorOf(s.hit)}33`, padding: '0 1px' }}
              >
                {s.text}
              </mark>
            ) : (
              <span key={i}>{s.text}</span>
            )
          )}
        </div>
      </div>
    )
  }

  return (
    <div style={{ marginTop: '10px' }}>
      {collapsible && <button
        type="button"
        onClick={() => setOpen(o => !o)}
        aria-expanded={open}
        style={{ background: 'transparent', border: '1px solid #3f3f46', color: '#d4d4d8', borderRadius: '4px', fontSize: '10px', fontWeight: 700, padding: '4px 8px', cursor: 'pointer' }}
      >
        {open ? '▾' : '▸'} HOW THE DECISION WAS MADE
      </button>}
      {open && (
        <>
          {/* Score card */}
          <div style={box} aria-label="Score card">
            <div style={head}>SCORE CARD</div>
            <div style={{ fontSize: '12px', color: '#e4e4e7', marginBottom: '8px' }}>
              {sc.abstained ? (
                <>
                  <b style={{ color: '#fca5a5' }}>Unclassified</b> — {sc.abstentionReasons.map(r => ABSTENTION_TEXT[r]).join(' ')}
                  {sc.top && <> Highest score: {genreLabel(sc.top.genre)} ({pct(sc.top.final)}).</>}
                </>
              ) : (
                <>
                  <b>{genreLabel(sc.decision)}</b> with a final score of <b>{pct(sc.confidence)}</b>
                  {sc.runnerUp && <> (next: {genreLabel(sc.runnerUp.genre)} {pct(sc.runnerUp.final)}, margin {pct(sc.margin)})</>}.
                </>
              )}
            </div>
            <div style={{ overflowX: 'auto' }}>
              <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '11.5px', color: '#d4d4d8' }}>
                <thead>
                  <tr style={{ color: '#a1a1aa', textAlign: 'right' }}>
                    <th style={{ textAlign: 'left', padding: '4px 6px' }}>Genre</th>
                    <th style={{ padding: '4px 6px' }}>Rule score</th>
                    <th style={{ padding: '4px 6px' }}>ML score</th>
                    <th style={{ padding: '4px 6px' }}>{sc.weights.rule} × rule</th>
                    <th style={{ padding: '4px 6px' }}>{sc.weights.ml} × ML</th>
                    <th style={{ padding: '4px 6px' }}>Final</th>
                  </tr>
                </thead>
                <tbody>
                  {sc.rows.map(r => (
                    <tr key={r.genre} style={{ borderTop: '1px solid #27272a', textAlign: 'right', fontWeight: r.genre === sc.decision ? 700 : 400, color: r.genre === sc.decision ? '#fff' : undefined }}>
                      <td style={{ textAlign: 'left', padding: '4px 6px' }}>{genreLabel(r.genre)}</td>
                      <td style={{ padding: '4px 6px' }}>{pct(r.ruleScore)}</td>
                      <td style={{ padding: '4px 6px' }}>{pct(r.mlScore)}</td>
                      <td style={{ padding: '4px 6px' }}>{pct(r.ruleContribution)}</td>
                      <td style={{ padding: '4px 6px' }}>{pct(r.mlContribution)}</td>
                      <td style={{ padding: '4px 6px' }}>{pct(r.final)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div style={{ ...small, marginTop: '8px' }}>
              {sc.formula}. {sc.threshold > 0 ? `Minimum score to answer: ${pct(sc.threshold)}.` : 'No minimum score.'} Needs at least {sc.config.minWords} words ({sc.wordCount} given).
              {' '}ML score: {sc.mlSource === 'TRAINED_MODEL' ? 'trained model' : 'in-app learned models'}. Rule profile: {sc.config.rulesProfile}.
            </div>
            {sc.flags.length > 0 && (
              <ul style={{ ...small, color: '#fcd34d', margin: '6px 0 0', paddingLeft: '16px' }}>
                {sc.flags.map(f => <li key={f}>{FLAG_TEXT[f]}</li>)}
              </ul>
            )}
            <div style={{ ...small, marginTop: '6px', fontStyle: 'italic' }}>
              {sc.confidenceNote} Weights: {sc.config.note}
            </div>
          </div>

          {/* Highlighted text */}
          {(transcription || translation) && (
            <div style={box}>
              <div style={head}>MATCHED RULE TERMS IN THE TEXT</div>
              {values.length > 0 ? (
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px', marginBottom: '8px' }}>
                  {values.map(v => {
                    const [ruleType, value] = v.split(':')
                    const c = colorOf({ ruleType, value })
                    return (
                      <span key={v} style={{ fontSize: '10px', padding: '2px 6px', borderRadius: '3px', border: `1px solid ${c}`, color: c }}>
                        {ruleType === 'GENRE' ? 'Genre' : 'Theme'}: {labelOf({ ruleType, value })}
                      </span>
                    )
                  })}
                </div>
              ) : (
                <div style={{ ...small, marginBottom: '8px' }}>No rule term matched this text.</div>
              )}
              {renderText('transcription', transcription)}
              {renderText('translation', translation)}
              {(result.unlocatedTerms?.length ?? 0) > 0 && (
                <div style={small}>Also matched after normalisation (not shown in the text): {result.unlocatedTerms!.map(u => u.term).join(', ')}</div>
              )}
            </div>
          )}

          {/* Location */}
          {result.locationResolution && (
            <div style={box}>
              <div style={head}>LOCATION</div>
              <div style={{ fontSize: '13px', color: '#fff', fontWeight: 700 }}>{result.locationResolution.label}</div>
              <div style={{ ...small, marginTop: '2px' }}>
                <b>{BASIS_LABEL[result.locationResolution.basis]}.</b> {result.locationResolution.explanation}
              </div>
              {result.locationResolution.candidates.length > 1 && (
                <div style={{ ...small, marginTop: '4px' }}>
                  Other evidence: {result.locationResolution.candidates
                    .filter(c => c.label !== result.locationResolution!.label)
                    .map(c => `${c.label} (${BASIS_LABEL[c.basis].toLowerCase()}${c.ambiguous ? ', ambiguous' : ''})`)
                    .join('; ') || '—'}
                </div>
              )}
            </div>
          )}

          {/* Themes */}
          {(result.themeExplanations?.length ?? 0) > 0 && (
            <div style={box}>
              <div style={head}>WHY THESE THEMES</div>
              {result.themeExplanations!.map(t => (
                <div key={t.value} style={{ marginBottom: '8px' }}>
                  <div style={{ fontSize: '12.5px', color: '#fff', fontWeight: 700 }}>
                    {themeLabel(t.value)} <span style={{ color: '#a1a1aa', fontWeight: 400 }}>({pct(t.confidence)})</span>
                  </div>
                  {t.matchedTerms.length > 0 && (
                    <div style={small}>Theme rule{t.ruleName ? ` “${t.ruleName}”` : ''} matched: {t.matchedTerms.join(', ')}.</div>
                  )}
                  {t.similarEntries.length > 0 && (
                    <div style={small}>Also a verified theme of the most similar archive entries: {t.similarEntries.join(', ')}.</div>
                  )}
                  {t.fromThisEntry && (
                    <div style={small}>Also this entry’s own verified theme: the entry is part of the model’s memory, so this is not independent evidence.</div>
                  )}
                  {(t.corpusDocuments ?? 0) > 0 && (
                    <div style={small}>Suggested by {t.corpusDocuments} reference text{t.corpusDocuments === 1 ? '' : 's'} of the training corpus (not archive entries).</div>
                  )}
                </div>
              ))}
            </div>
          )}
        </>
      )}
    </div>
  )
}
