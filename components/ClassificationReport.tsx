'use client'

// Full-width classification report shown under the classifier on the Classification page.
// Tabs: Summary (results, scores, abstention, score chart) · Score card & evidence (DecisionDetails:
// formula table, highlighted rule terms, location basis, theme evidence) · Words & translation (lexicon
// words found / not found, English and Bisaya (Cebuano) with their origin) · Recording.
// Everything comes from /api/classify and /api/translate; nothing here is computed or invented in the browser.

import { useState, useId } from 'react'
import DecisionDetails from '@/components/DecisionDetails'
import TranscriptionPlayer from '@/components/TranscriptionPlayer'
import { ABSTENTION_TEXT, ScoreCard } from '@/lib/classification/decision'
import type { AutoTranslateState } from '@/lib/translation/useAutoTranslate'
import { TRANSCRIPTION_SOURCE_LABEL, TranscriptionSource } from '@/lib/transcription/provenance'

const BASIS_LABEL: Record<string, string> = {
  TEXT_MENTION: 'Named in the text',
  RECORDED_METADATA: 'Recorded with the entry (not predicted)',
  SOURCE_DOCUMENT: 'Named in the source citation',
  NOT_IDENTIFIED: 'Not identified',
}

export interface ReportSubject {
  kind: 'ARCHIVE' | 'CUSTOM'
  title: string
  recordedGenre?: string | null
  transcription: string
  /** the English the classifier read */
  english: string
  englishOrigin: 'ARCHIVE' | 'AUTOMATIC' | 'EDITED' | 'NONE'
  bisaya: string
  bisayaOrigin: 'ARCHIVE' | 'AUTOMATIC' | 'NONE'
  audio?: { url: string; name?: string; local?: boolean } | null
  transcriptionSource?: string | null
}

interface Props {
  result: any
  subject: ReportSubject
  lexicon: AutoTranslateState
  genreLabel: (code: string) => string
  themeLabel: (code: string) => string
}

const card: React.CSSProperties = { background: '#18181b', border: '1px solid #27272a', borderRadius: '6px', padding: '12px 14px' }
const label: React.CSSProperties = { fontSize: '10.5px', fontWeight: 800, color: '#a1a1aa', letterSpacing: '0.06em', marginBottom: '6px', textTransform: 'uppercase' }
const big: React.CSSProperties = { fontSize: '17px', fontWeight: 700, color: '#fff', lineHeight: 1.3 }
const note: React.CSSProperties = { fontSize: '11.5px', color: '#a1a1aa', lineHeight: 1.5, marginTop: '4px' }
const pct = (x: number | null | undefined) => (x === null || x === undefined ? '—' : `${(x * 100).toFixed(1)}%`)
const RULE = '#f59e0b'
const ML = '#38bdf8'

const ORIGIN_TEXT: Record<string, string> = {
  ARCHIVE: 'From the archive (human translation)',
  AUTOMATIC: 'Automatic, from the lexicon (coverage below; not a verified translation)',
  EDITED: 'Automatic, then edited on this page',
  NONE: 'None',
}

function ScoreChart({ sc, genreLabel }: { sc: ScoreCard; genreLabel: (c: string) => string }) {
  return (
    <figure style={{ margin: 0 }} aria-label="Final score per genre: rule part plus machine-learning part">
      <div style={{ display: 'grid', gap: '8px' }}>
        {sc.rows.map(r => (
          <div key={r.genre} style={{ display: 'grid', gridTemplateColumns: 'minmax(110px, 180px) 1fr 56px', alignItems: 'center', gap: '10px', fontSize: '12px' }}>
            <span style={{ color: r.genre === sc.decision ? '#fff' : '#d4d4d8', fontWeight: r.genre === sc.decision ? 700 : 400 }}>{genreLabel(r.genre)}</span>
            <div style={{ position: 'relative', height: '14px', background: '#27272a', borderRadius: '3px' }}>
              <div title={`Rule part ${pct(r.ruleContribution)}`} style={{ position: 'absolute', left: 0, top: 0, bottom: 0, width: `${r.ruleContribution * 100}%`, background: RULE, borderRadius: '3px 0 0 3px' }} />
              <div title={`ML part ${pct(r.mlContribution)}`} style={{ position: 'absolute', left: `${r.ruleContribution * 100}%`, top: 0, bottom: 0, width: `${r.mlContribution * 100}%`, background: ML }} />
              {sc.threshold > 0 && <div aria-hidden style={{ position: 'absolute', left: `${sc.threshold * 100}%`, top: '-3px', bottom: '-3px', width: '2px', background: '#f4f4f5' }} />}
            </div>
            <span style={{ textAlign: 'right', fontVariantNumeric: 'tabular-nums', color: '#e4e4e7' }}>{pct(r.final)}</span>
          </div>
        ))}
      </div>
      <figcaption style={{ ...note, display: 'flex', gap: '14px', flexWrap: 'wrap', marginTop: '10px' }}>
        <span><span style={{ display: 'inline-block', width: 10, height: 10, background: RULE, marginRight: 5, verticalAlign: 'middle' }} />{sc.weights.rule} × rule score</span>
        <span><span style={{ display: 'inline-block', width: 10, height: 10, background: ML, marginRight: 5, verticalAlign: 'middle' }} />{sc.weights.ml} × ML score</span>
        {sc.threshold > 0 && <span><span style={{ display: 'inline-block', width: 2, height: 12, background: '#f4f4f5', marginRight: 6, verticalAlign: 'middle' }} />minimum to answer ({pct(sc.threshold)})</span>}
        <span>Scale 0–100%. Exact values: Score card tab.</span>
      </figcaption>
    </figure>
  )
}

export default function ClassificationReport({ result, subject, lexicon, genreLabel, themeLabel }: Props) {
  const [tab, setTab] = useState<'summary' | 'evidence' | 'words' | 'recording'>('summary')
  const uid = useId()
  const sc: ScoreCard | undefined = result?.scoreCard
  const decided = sc && !sc.abstained ? sc.rows.find(r => r.genre === sc.decision) : null
  const top = decided || sc?.top || null
  const loc = result?.locationResolution
  const themes: { value: string; confidence: number }[] = result?.themes || []
  const tabs = [
    { id: 'summary', label: 'Summary' },
    { id: 'evidence', label: 'Score card & evidence' },
    { id: 'words', label: 'Words & translation' },
    { id: 'recording', label: 'Recording' },
  ] as const

  // lexicon analysis of the Manobo text (same pipeline as the Translator page)
  const lr = lexicon.result
  const cov = lr?.coverage
  const found = (lr?.matchedPhrases || []).filter(m => m.kind !== 'LEARNED' && m.sourceCorpus !== 'LEARNED_ALIGNMENT')
  const learned = (lr?.matchedPhrases || []).filter(m => m.kind === 'LEARNED' || m.sourceCorpus === 'LEARNED_ALIGNMENT')

  return (
    <section id="classification-report" aria-label="Classification report" style={{ marginTop: '24px', background: '#121214', border: '1px solid #2d2d34', borderRadius: '8px', color: '#e4e4e7' }}>
      <div style={{ padding: '16px 20px 0', display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', flexWrap: 'wrap', gap: '6px' }}>
        <h3 style={{ margin: 0, fontSize: '16px', fontWeight: 700, color: '#fff' }}>Classification report</h3>
        <span style={{ fontSize: '12px', color: '#a1a1aa' }}>{subject.kind === 'ARCHIVE' ? `Archive entry: ${subject.title}` : 'Text entered on this page'}</span>
      </div>
      <div role="tablist" aria-label="Report sections" style={{ display: 'flex', gap: '4px', padding: '12px 20px 0', borderBottom: '1px solid #27272a', overflowX: 'auto' }}>
        {tabs.map(t => (
          <button
            key={t.id}
            type="button"
            role="tab"
            id={`${uid}-tab-${t.id}`}
            aria-selected={tab === t.id}
            aria-controls={`${uid}-panel-${t.id}`}
            onClick={() => setTab(t.id)}
            style={{ padding: '8px 14px', background: tab === t.id ? '#27272a' : 'transparent', color: tab === t.id ? '#fff' : '#a1a1aa', borderTop: `1px solid ${tab === t.id ? '#3f3f46' : 'transparent'}`, borderLeft: `1px solid ${tab === t.id ? '#3f3f46' : 'transparent'}`, borderRight: `1px solid ${tab === t.id ? '#3f3f46' : 'transparent'}`, borderBottom: 'none', borderRadius: '6px 6px 0 0', fontSize: '12.5px', fontWeight: 700, cursor: 'pointer', whiteSpace: 'nowrap' }}
          >
            {t.label}
          </button>
        ))}
      </div>

      <div role="tabpanel" id={`${uid}-panel-${tab}`} aria-labelledby={`${uid}-tab-${tab}`} style={{ padding: '18px 20px 20px' }}>
        {tab === 'summary' && (
          <div style={{ display: 'grid', gap: '14px' }}>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))', gap: '12px' }}>
              <div style={card} data-testid="report-genre">
                <div style={label}>Predicted genre</div>
                {sc?.abstained ? (
                  <>
                    <div style={{ ...big, color: '#fca5a5' }}>Not classified</div>
                    <div style={note}>Sent to a human reviewer. Highest score: {top ? `${genreLabel(top.genre)} (${pct(top.final)})` : '—'}.</div>
                  </>
                ) : (
                  <div style={big}>{sc ? genreLabel(sc.decision) : genreLabel(result?.genre?.value || 'UNCLASSIFIED')}</div>
                )}
                {subject.kind === 'ARCHIVE' && subject.recordedGenre && <div style={note}>Genre recorded in the archive: {genreLabel(subject.recordedGenre)}</div>}
              </div>
              <div style={card} data-testid="report-abstention">
                <div style={label}>Abstention status</div>
                <div style={{ ...big, color: sc?.abstained ? '#fca5a5' : '#86efac' }}>{sc ? (sc.abstained ? 'Abstained' : 'Answered') : '—'}</div>
                <div style={note}>{sc ? (sc.abstained ? sc.abstentionReasons.map(r => ABSTENTION_TEXT[r]).join(' ') : `The final score reached the minimum of ${pct(sc.threshold)}.`) : 'No score card returned.'}</div>
              </div>
              <div style={card} data-testid="report-scores">
                <div style={label}>Scores for {top ? genreLabel(top.genre) : 'the top genre'}</div>
                <div style={{ display: 'grid', gridTemplateColumns: 'auto 1fr', gap: '2px 12px', fontSize: '13px' }}>
                  <span style={{ color: RULE }}>Rule-based score</span><b style={{ textAlign: 'right' }}>{pct(top?.ruleScore)}</b>
                  <span style={{ color: ML }}>ML model score</span><b style={{ textAlign: 'right' }}>{pct(top?.mlScore)}</b>
                  <span>Final combined score</span><b style={{ textAlign: 'right' }}>{pct(top?.final)}</b>
                </div>
                <div style={note}>{sc ? `${sc.formula}.` : ''} The final score is used as the confidence; it is not a calibrated probability.</div>
              </div>
              <div style={card} data-testid="report-model">
                <div style={label}>Model</div>
                <div style={{ fontSize: '13px', color: '#fff', fontWeight: 600, wordBreak: 'break-word' }}>{result?.modelVersion || 'unversioned'}</div>
                <div style={note}>{sc ? (sc.mlSource === 'TRAINED_MODEL' ? 'Trained model (TF-IDF + Logistic Regression)' : 'In-app learned models (fallback)') : ''}{sc ? ` · rule profile: ${sc.config.rulesProfile}` : ''}</div>
                <div style={note}>Machine prediction, not reviewed by a human.</div>
              </div>
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))', gap: '12px' }}>
              <div style={card} data-testid="report-themes">
                <div style={label}>Predicted theme{themes.length === 1 ? '' : 's'}</div>
                {themes.length ? (
                  <ul style={{ margin: 0, paddingLeft: '18px', fontSize: '13px', lineHeight: 1.7 }}>
                    {themes.map(t => <li key={t.value}><b>{themeLabel(t.value)}</b> <span style={{ color: '#a1a1aa' }}>score {pct(t.confidence)}</span></li>)}
                  </ul>
                ) : <div style={note}>No theme reached the minimum score.</div>}
                <div style={note}>Why: Score card &amp; evidence tab.</div>
              </div>
              <div style={card} data-testid="report-location">
                <div style={label}>Identified location</div>
                {loc ? (
                  <>
                    <div style={{ ...big, fontSize: '15px' }}>{loc.label}</div>
                    <div style={note}><b style={{ color: '#d4d4d8' }}>{BASIS_LABEL[loc.basis] || loc.basis}.</b> {loc.explanation}</div>
                  </>
                ) : <div style={note}>Location Not Identified.</div>}
              </div>
            </div>

            {sc && sc.rows.length > 0 && (
              <div style={card}>
                <div style={label}>Final score per genre</div>
                <ScoreChart sc={sc} genreLabel={genreLabel} />
              </div>
            )}
          </div>
        )}

        {tab === 'evidence' && (
          sc ? (
            <DecisionDetails result={result} transcription={subject.transcription} translation={subject.english} genreLabel={genreLabel} themeLabel={themeLabel} collapsible={false} />
          ) : <div style={note}>The server returned no score card for this result.</div>
        )}

        {tab === 'words' && (
          <div style={{ display: 'grid', gap: '12px' }}>
            <div style={card} aria-busy={lexicon.loading} data-testid="report-words">
              <div style={label}>Manobo words in the lexicon</div>
              {!subject.transcription.trim() ? (
                <div style={note}>There is no Manobo text to look up.</div>
              ) : lexicon.loading || (!lr && !lexicon.error) ? (
                <div style={note}>Looking up the words in the lexicon…</div>
              ) : lexicon.error ? (
                <div style={{ ...note, color: '#fca5a5' }}>The lexicon lookup failed: {lexicon.error}</div>
              ) : (
                <>
                  {cov && cov.totalWords > 0 && cov.phraseWords === cov.totalWords && found.length === 1 && found[0].kind === 'PHRASE' && (
                    <div data-testid="report-whole-phrase" style={{ fontSize: '12px', color: '#fde68a', background: 'rgba(245,158,11,0.08)', border: '1px solid rgba(245,158,11,0.35)', borderRadius: '4px', padding: '6px 8px', marginBottom: '8px', lineHeight: 1.5 }}>
                      The whole text matched one stored translation pair{subject.kind === 'ARCHIVE' ? ': every archive text is also stored as a phrase pair in the translation table, so this is most likely the entry’s own translation' : ''}. This coverage therefore does not show how many of its words the lexicon knows.
                    </div>
                  )}
                  {cov && (
                    <div style={{ fontSize: '13px', marginBottom: '8px' }}>
                      <b>{cov.translatedWords} of {cov.totalWords}</b> words found ({pct(cov.coverage)} coverage: phrases {cov.phraseWords}, listed words {cov.lexiconWords}, by affix {cov.morphologyWords}). Coverage says which words the lexicon knows, not that the translation is correct.
                    </div>
                  )}
                  <div style={{ fontSize: '11.5px', color: '#a1a1aa', marginBottom: '4px' }}>Found ({found.length})</div>
                  {found.length ? (
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px', marginBottom: '10px' }}>
                      {found.map((m, i) => (
                        <span key={i} title={m.kind === 'PHRASE' ? 'Whole phrase' : m.kind === 'MORPHOLOGY' ? 'Found by removing an affix' : 'Listed word'} style={{ fontSize: '12px', padding: '3px 8px', borderRadius: '4px', background: 'rgba(34,197,94,0.12)', border: '1px solid rgba(34,197,94,0.4)', color: '#d1fae5' }}>
                          {m.original} <span style={{ color: '#a1a1aa' }}>→ {m.translated}</span>{m.kind === 'PHRASE' ? ' · phrase' : m.kind === 'MORPHOLOGY' ? ' · affix' : ''}
                        </span>
                      ))}
                    </div>
                  ) : <div style={{ ...note, marginBottom: '10px' }}>No word of this text is in the lexicon.</div>}
                  <div style={{ fontSize: '11.5px', color: '#a1a1aa', marginBottom: '4px' }}>Not in the lexicon ({cov?.untranslatedList.length ?? 0})</div>
                  {cov && cov.untranslatedList.length ? (
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px' }} data-testid="report-untranslated">
                      {cov.untranslatedList.map(u => (
                        <span key={u.normalized} style={{ fontSize: '12px', padding: '3px 8px', borderRadius: '4px', background: '#27272a', border: '1px solid #3f3f46', color: '#e4e4e7' }}>{u.word}{u.count > 1 ? ` ×${u.count}` : ''}</span>
                      ))}
                    </div>
                  ) : <div style={note}>Every word was found.</div>}
                  {learned.length > 0 && <div style={note}>{learned.length} further word{learned.length === 1 ? ' has' : 's have'} only a learned (statistical) suggestion; these are not counted as found.</div>}
                </>
              )}
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))', gap: '12px' }}>
              {([
                ['English', subject.english, subject.englishOrigin],
                ['Bisaya (Cebuano)', subject.bisaya, subject.bisayaOrigin],
              ] as const).map(([name, text, origin]) => (
                <div key={name} style={card} data-testid={`report-${name === 'English' ? 'english' : 'bisaya'}`}>
                  <div style={label}>{name} translation</div>
                  {text.trim() ? <div style={{ fontSize: '13.5px', lineHeight: 1.6, whiteSpace: 'pre-wrap' }}>{text}</div> : <div style={note}>No {name} translation{subject.kind === 'ARCHIVE' ? ' is stored for this entry' : ''}.</div>}
                  <div style={note}>{ORIGIN_TEXT[text.trim() ? origin : 'NONE']}{name === 'English' && text.trim() ? '. The classifier read this English together with the Manobo text.' : ''}</div>
                  {name !== 'English' && <div style={note}>The archive keeps one translation for Bisaya and Cebuano.</div>}
                </div>
              ))}
            </div>
          </div>
        )}

        {tab === 'recording' && (
          <div style={{ display: 'grid', gap: '12px' }}>
            {subject.audio ? (
              <>
                <TranscriptionPlayer src={subject.audio.url} label={subject.audio.local ? `RECORDING · ${subject.audio.name || 'local file'} (on this computer only)` : 'ORIGINAL RECORDING'} />
                {subject.kind === 'ARCHIVE' && (
                  <div style={card}>
                    <div style={label}>How the transcription was made</div>
                    <div style={{ fontSize: '13px' }}>{subject.transcriptionSource ? TRANSCRIPTION_SOURCE_LABEL[subject.transcriptionSource as TranscriptionSource] || subject.transcriptionSource : 'Not recorded for this entry.'}</div>
                  </div>
                )}
              </>
            ) : (
              <div style={{ ...card, textAlign: 'center', color: '#a1a1aa', fontSize: '13px' }} data-testid="report-no-recording">
                {subject.kind === 'ARCHIVE' ? 'This archive entry has no recording.' : 'No recording was chosen. You can pick one above (it stays on this computer).'}
              </div>
            )}
            {subject.transcription.trim() && (
              <div style={card}>
                <div style={label}>Original text (Manobo)</div>
                <div style={{ fontSize: '13.5px', lineHeight: 1.7, whiteSpace: 'pre-wrap', maxHeight: '260px', overflowY: 'auto' }}>{subject.transcription}</div>
              </div>
            )}
          </div>
        )}
      </div>
    </section>
  )
}
