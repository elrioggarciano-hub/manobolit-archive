'use client'

// How a saved classification was reached: rule score, ML score and final score per genre, the formula, the
// threshold and any abstention reason. Used in the Review Queue for the classification saved when an entry
// was created or edited. It is the same score card the Classification page shows (lib/classification/decide.ts).
import { ScoreCard, ABSTENTION_TEXT, FLAG_TEXT } from '@/lib/classification/decision'
import { genreInk } from '@/lib/genreTaxonomy'

const SOURCE_LABEL: Record<string, string> = {
  RULES_PLUS_COLAB_MODEL: 'Rules + trained model',
  RULES_PLUS_LEARNED_ENSEMBLE: 'Rules + in-app learned models',
}

const th: React.CSSProperties = { textAlign: 'right', padding: '4px 8px', fontSize: '11px', fontWeight: 700, color: 'var(--text-secondary)', whiteSpace: 'nowrap' }
const td: React.CSSProperties = { textAlign: 'right', padding: '4px 8px', fontSize: '12.5px', borderTop: '1px solid var(--border-color)', fontVariantNumeric: 'tabular-nums' }
const pct = (x: number) => `${(x * 100).toFixed(1)}%`

export default function SavedScoreCard({
  scoreCard,
  suggestedGenre,
  confidenceScore,
  predictionSource,
  modelVersion,
  classifiedAt,
  hasClassification,
  genreLabel = (c: string) => c,
}: {
  scoreCard: ScoreCard | null
  suggestedGenre: string
  confidenceScore: number | null
  predictionSource: string | null
  modelVersion: string | null
  classifiedAt?: string | null
  hasClassification: boolean
  genreLabel?: (code: string) => string
}) {
  const box: React.CSSProperties = {
    background: 'rgba(143, 0, 13, 0.04)',
    border: '1px solid rgba(143, 0, 13, 0.15)',
    borderRadius: '8px',
    padding: '10px 14px',
    fontSize: '13px',
    minWidth: 0,
  }

  if (!hasClassification) {
    return (
      <div style={box} data-testid="saved-score-card">
        <span style={{ color: 'var(--text-secondary)' }}>No saved classification for this entry yet. Open it on the Classification page to see its score card.</span>
      </div>
    )
  }

  const source = predictionSource ? SOURCE_LABEL[predictionSource] || predictionSource : 'Not recorded'
  const decided = scoreCard ? scoreCard.decision : suggestedGenre
  const decisionText = decided === 'UNCLASSIFIED' ? 'Not classified (sent to a reviewer)' : genreLabel(decided)

  return (
    <div style={box} data-testid="saved-score-card">
      <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', gap: '6px 16px', alignItems: 'baseline' }}>
        <div>
          <span style={{ color: 'var(--text-secondary)', marginRight: '6px' }}>System suggestion:</span>
          <strong style={{ color: decided === 'UNCLASSIFIED' ? 'var(--text-primary)' : genreInk(decided), fontSize: '14px' }}>{decisionText}</strong>
        </div>
        <div style={{ color: 'var(--text-secondary)', fontSize: '12px' }}>
          Final score: <strong style={{ color: 'var(--text-primary)' }}>{confidenceScore === null ? '—' : pct(confidenceScore)}</strong>
          {' · '}{source}{modelVersion ? ` (${modelVersion})` : ''}
          {classifiedAt ? ` · ${new Date(classifiedAt).toLocaleDateString()}` : ''}
        </div>
      </div>

      {scoreCard ? (
        <>
          <div style={{ overflowX: 'auto', marginTop: '8px' }}>
            <table style={{ borderCollapse: 'collapse', width: '100%' }} aria-label="Rule score, ML score and final score per genre">
              <thead>
                <tr>
                  <th style={{ ...th, textAlign: 'left' }}>Genre</th>
                  <th style={th}>Rule score</th>
                  <th style={th}>ML score</th>
                  <th style={th}>Final = {scoreCard.weights.rule}·rule + {scoreCard.weights.ml}·ML</th>
                </tr>
              </thead>
              <tbody>
                {scoreCard.rows.slice(0, 4).map(r => (
                  <tr key={r.genre}>
                    <td style={{ ...td, textAlign: 'left', fontWeight: 700, color: genreInk(r.genre) }}>{genreLabel(r.genre)}</td>
                    <td style={td}>{r.ruleScore.toFixed(3)}</td>
                    <td style={td}>{r.mlScore.toFixed(3)}</td>
                    <td style={{ ...td, fontWeight: 700 }}>{r.final.toFixed(3)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div style={{ marginTop: '6px', fontSize: '11.5px', color: 'var(--text-secondary)', lineHeight: 1.5 }}>
            {scoreCard.abstained
              ? <>Abstained: {scoreCard.abstentionReasons.map(r => ABSTENTION_TEXT[r]).join(' ')} </>
              : <>Answered: the top final score is at least the threshold {scoreCard.threshold} and the text has at least {scoreCard.config.minWords} words. </>}
            {scoreCard.flags.filter(f => f !== 'IN_APP_ENSEMBLE').map(f => FLAG_TEXT[f]).join(' ')}
            {scoreCard.rows.length > 4 ? ` ${scoreCard.rows.length - 4} more genres scored lower.` : ''}
          </div>
        </>
      ) : (
        <div style={{ marginTop: '6px', fontSize: '11.5px', color: 'var(--text-secondary)' }}>
          This classification was saved before the score card was stored (6 Dec 2026), so its rule and ML scores are not available here.
          Save the entry again, or open it on the Classification page, to see them.
        </div>
      )}
    </div>
  )
}
