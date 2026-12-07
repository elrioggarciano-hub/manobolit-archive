'use client'

// Shows an automatic translation with its coverage figures: words translated out of the total, how
// (phrase / lexicon / affix), the quality level, and the words that are not in the lexicon. Used on the
// Classification page (custom text) and in the entry form, where it is only a suggestion.

import type { AutoTranslateState } from '@/lib/translation/useAutoTranslate'

interface Props {
  title: string
  state: AutoTranslateState
  /** shown when there is no source text yet */
  emptyHint?: string
  action?: { label: string; onClick: () => void; disabled?: boolean; note?: string }
  maxHeight?: number
}

const LEVEL_COLOR: Record<string, string> = {
  VERIFIED_PHRASE: '#22c55e',
  HIGH_COVERAGE: '#22c55e',
  PARTIAL: '#f59e0b',
  LOW: '#ef4444',
  NONE: '#ef4444',
}

export default function TranslationSuggestion({ title, state, emptyHint, action, maxHeight = 160 }: Props) {
  const r = state.result
  const cov = r?.coverage
  const neural = r?.engineType === 'COLAB_NEURAL_NMT'
  return (
    <div
      aria-label={title}
      aria-busy={state.loading}
      style={{ border: '1px dashed rgba(148,163,184,0.45)', borderRadius: '6px', padding: '10px 12px', background: 'rgba(148,163,184,0.06)', fontSize: '12px', lineHeight: 1.5 }}
    >
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px', marginBottom: '6px' }}>
        <span style={{ fontSize: '10.5px', fontWeight: 800, letterSpacing: '0.05em', opacity: 0.75 }}>
          {title} · {neural ? 'AUTOMATIC (NEURAL MODEL)' : 'AUTOMATIC (LEXICON)'}
        </span>
        {state.loading && <span style={{ fontSize: '10px', opacity: 0.7 }}>Translating…</span>}
      </div>

      {state.error && <div role="alert" style={{ color: '#ef4444' }}>Automatic translation is unavailable: {state.error}</div>}
      {!r && !state.loading && !state.error && <div style={{ opacity: 0.6, fontStyle: 'italic' }}>{emptyHint || 'Type text to see a translation.'}</div>}

      {r && (
        <>
          <div style={{ whiteSpace: 'pre-wrap', maxHeight, overflowY: 'auto', opacity: state.loading ? 0.6 : 1 }}>{r.translatedText || '—'}</div>
          {cov && (
            <div style={{ marginTop: '6px', fontSize: '11px' }}>
              <b data-testid="coverage-line">
                {cov.translatedWords}/{cov.totalWords} words translated ({Math.round(cov.coverage * 100)}%)
              </b>
              {' · '}
              <span style={{ color: LEVEL_COLOR[cov.quality.level] || 'inherit', fontWeight: 700 }}>{cov.quality.label}</span>
              <span style={{ opacity: 0.75 }}>
                {' '}— phrases {cov.phraseWords}, lexicon {cov.lexiconWords}, affix + root {cov.morphologyWords}
                {cov.learnedSuggestionWords > 0 && <>; {cov.learnedSuggestionWords} learned suggestion{cov.learnedSuggestionWords === 1 ? '' : 's'} shown but not counted</>}
              </span>
              {cov.untranslatedList.length > 0 && (
                <div style={{ marginTop: '3px' }}>
                  <span style={{ opacity: 0.75 }}>Not in the lexicon: </span>
                  {cov.untranslatedList.slice(0, 15).map(u => u.word).join(', ')}
                  {cov.untranslatedList.length > 15 && ` … (+${cov.untranslatedList.length - 15})`}
                </div>
              )}
              <div style={{ marginTop: '3px', opacity: 0.7, fontStyle: 'italic' }}>{cov.quality.note}</div>
            </div>
          )}
        </>
      )}

      {action && (
        <div style={{ marginTop: '8px', display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
          <button
            type="button"
            onClick={action.onClick}
            disabled={action.disabled || !r || state.loading}
            style={{ padding: '4px 10px', borderRadius: '4px', border: '1px solid rgba(56,189,248,0.6)', background: 'transparent', color: '#38bdf8', fontWeight: 700, fontSize: '11px', cursor: action.disabled || !r || state.loading ? 'default' : 'pointer', opacity: action.disabled || !r || state.loading ? 0.5 : 1 }}
          >
            {action.label}
          </button>
          {action.note && <span style={{ fontSize: '10.5px', opacity: 0.7 }}>{action.note}</span>}
        </div>
      )}
    </div>
  )
}
