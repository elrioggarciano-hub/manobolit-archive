'use client'

import { useState, useEffect, useMemo } from 'react'
import { useRouter } from 'next/navigation'
import { useLanguage } from '@/lib/context/LanguageContext'
import { useGenreTaxonomy } from '@/lib/genreTaxonomy'
import type { ClassificationResult, ModelComparisonReport } from '@/lib/classification'
import ClassificationReport, { ReportSubject } from '@/components/ClassificationReport'
import TranslationSuggestion from '@/components/TranslationSuggestion'
import TranscriptionPlayer from '@/components/TranscriptionPlayer'
import { useAutoTranslate } from '@/lib/translation/useAutoTranslate'

// Every result on this page comes from the server (database rule base + models trained on the live corpus
// and verified entries). Nothing is classified in the browser from the bundled seed files.
const EMPTY_RESULT: ClassificationResult = {
  genre: { value: 'UNCLASSIFIED', confidence: 0, rulesApplied: [], allScores: [] },
  themes: [],
  location: null,
  rulesApplied: [],
  overallConfidence: 0,
  ruleDetails: {},
}

export interface DBEntry {
  id: string
  title: string
  manoboTitle?: string | null
  englishTitle?: string | null
  type: string
  content: string
  transcription?: string | null
  translation?: string | null
  bisayaTranslation?: string | null
  communityLocation?: string | null
  municipality?: string | null
  barangay?: string | null
  genre: string
  themes: string[]
  culturalElements: string[]
  audioFile?: string | null
  transcriptionSource?: string | null
}

export interface HoldoutSystemRow {
  system: string
  accuracy: number
  macroPrecision: number
  macroRecall: number
  macroF1: number
  coverage: number
  accuracyOnAnswered: number
}

export interface HoldoutEvaluationReport {
  runId: string
  date: string
  trainSize: number
  testSize: number
  notes: string
  systems: HoldoutSystemRow[]
}

interface ClassificationClientProps {
  dbEntries?: DBEntry[]
  /** LOOCV benchmark computed on the server from the database corpus, rule base and archive entries */
  comparativeReport: ModelComparisonReport
  /** Latest independent hold-out evaluation run saved in PostgreSQL */
  holdoutReport?: HoldoutEvaluationReport | null
}

function formatName(val: string): string {
  if (!val) return 'None'
  return val.replace(/_/g, ' ').toLowerCase().replace(/\b\w/g, c => c.toUpperCase())
}

type ConfidenceTier = 'weak' | 'moderate' | 'strong'

function getConfidenceTier(pct: number, t?: (k: string) => string): { tier: ConfidenceTier; color: string; label: string } {
  // In a 4-genre probability space, random chance baseline is 25%.
  // Scores < 28% are low, 28%-59% moderate, >= 60% high. A high score is not a confirmation: only a human
  // reviewer confirms a classification (see the score card in components/DecisionDetails.tsx).
  const lbl = t
    ? (pct < 28 ? t('diag_confidence_needs_review') : pct < 60 ? t('diag_confidence_moderate') : t('diag_confidence_confirmed'))
    : (pct < 28 ? 'Needs Review' : pct < 60 ? 'Moderate' : 'Confirmed')
  if (pct < 28) return { tier: 'weak', color: '#ef4444', label: lbl }
  if (pct < 60) return { tier: 'moderate', color: '#f59e0b', label: lbl }
  return { tier: 'strong', color: '#10b981', label: lbl }
}

export default function ClassificationClient({ dbEntries = [], comparativeReport, holdoutReport = null }: ClassificationClientProps) {
  const router = useRouter()

  // Entries come only from the archive database; with an empty archive the simulator starts in custom-text mode
  const entriesList = dbEntries
  const initialEntry: DBEntry | undefined = entriesList[0]

  // Primary oral text (transcription + translation only, excluding title and researcher commentary)
  const getEntryClassificationText = (entry: DBEntry) => {
    const parts = [
      entry.transcription,
      entry.translation,
    ].filter(Boolean)
    return parts.join(' ')
  }

  const { t, language } = useLanguage()
  // Genre names from the taxonomy table (Admin → Dataset & Taxonomies)
  const { titleOf: genreTitle } = useGenreTaxonomy()
  const [selectedEntryId, setSelectedEntryId] = useState<string>(initialEntry?.id || 'custom')
  const [inputText, setInputText] = useState(initialEntry ? getEntryClassificationText(initialEntry) : '')
  const [inputTranscription, setInputTranscription] = useState(initialEntry ? (initialEntry.transcription || '') : '')
  const [selectedTranslation, setSelectedTranslation] = useState(initialEntry?.translation || '')
  const [selectedBisayaTranslation, setSelectedBisayaTranslation] = useState(initialEntry?.bisayaTranslation || '')
  const [selectedGenreFilter, setSelectedGenreFilter] = useState<string>('ALL')
  const [showBenchmarkModal, setShowBenchmarkModal] = useState<boolean>(false)
  const [showTechnicalDetails, setShowTechnicalDetails] = useState<boolean>(false)
  const [isDefenseMode, setIsDefenseMode] = useState<boolean>(false)

  useEffect(() => {
    if (typeof window !== 'undefined') {
      const params = new URLSearchParams(window.location.search)
      if (params.has('defense') || params.has('panel')) {
        setIsDefenseMode(true)
      }

      const handleKeyDown = (e: KeyboardEvent) => {
        if (e.ctrlKey && e.shiftKey && (e.key === 'D' || e.key === 'd')) {
          e.preventDefault()
          setIsDefenseMode(prev => !prev)
        }
      }
      window.addEventListener('keydown', handleKeyDown)
      return () => window.removeEventListener('keydown', handleKeyDown)
    }
  }, [])

  // Execution state: do not automatically display results when user selects an entry
  const [hasExecuted, setHasExecuted] = useState(false)
  const [isAnalyzing, setIsAnalyzing] = useState(false)
  const [analysisPhase, setAnalysisPhase] = useState<1 | 2 | 3>(1)
  const [analysisProgress, setAnalysisProgress] = useState(0)
  const [serverResult, setServerResult] = useState<any>(null)

  // Custom text: the user types Manobo text; English and Bisaya (Cebuano) are translated automatically
  // (debounced, same lexicon pipeline as the Translator page). The English box stays editable and the
  // classifier uses exactly what it contains (the classifier reads the Manobo text and the English only).
  const customMode = selectedEntryId === 'custom'
  const [translationEdited, setTranslationEdited] = useState(false)
  const [usedTranslation, setUsedTranslation] = useState<{ source: 'AUTOMATIC' | 'EDITED' | 'ARCHIVE'; coverage: number | null } | null>(null)
  const autoEn = useAutoTranslate(inputTranscription, 'msm', 'en', { enabled: customMode })
  const autoCeb = useAutoTranslate(inputTranscription, 'msm', 'ceb', { enabled: customMode })
  const autoEnText = autoEn.result?.translatedText ?? ''
  const autoCebText = autoCeb.result?.translatedText ?? ''
  // when no word could be translated, the output only repeats the Manobo words: do not pass it on as English
  const autoEnUsable = autoEn.result?.coverage?.quality.level !== 'NONE'
  useEffect(() => {
    if (customMode && !translationEdited) setSelectedTranslation(inputTranscription.trim() && autoEnUsable ? autoEnText : '')
  }, [customMode, translationEdited, autoEnText, autoEnUsable, inputTranscription])
  useEffect(() => {
    if (customMode) setSelectedBisayaTranslation(inputTranscription.trim() ? autoCebText : '')
  }, [customMode, autoCebText, inputTranscription])
  useEffect(() => {
    if (customMode) setInputText([inputTranscription, selectedTranslation].filter(x => x && x.trim()).join(' '))
  }, [customMode, inputTranscription, selectedTranslation])
  // Optional recording to transcribe by ear. It is played from this computer only (object URL); nothing is uploaded.
  const [localAudio, setLocalAudio] = useState<{ url: string; name: string } | null>(null)
  useEffect(() => () => { if (localAudio) URL.revokeObjectURL(localAudio.url) }, [localAudio])
  useEffect(() => { if (!customMode) setLocalAudio(null) }, [customMode])

  // What the last classification was run on (kept fixed so later edits do not change the report),
  // and a lexicon look-up of its Manobo text for the report's "Words & translation" tab.
  const [reportSubject, setReportSubject] = useState<ReportSubject | null>(null)
  const reportLex = useAutoTranslate(reportSubject?.transcription || '', 'msm', 'en', { enabled: !!reportSubject, delay: 0 })

  // while the automatic English is being produced, classifying would use an outdated translation
  const englishPending = customMode && !translationEdited && autoEn.loading

  // The server's result (database rule base + Colab-trained model / models trained on the live corpus and
  // verified entries). If the server cannot be reached, the page says so instead of classifying locally.
  const classificationResult = useMemo((): ClassificationResult => {
    if (!serverResult) return EMPTY_RESULT
    return {
      algorithmMode: 'HYBRID_ENSEMBLE',
      genre: {
        value: serverResult.genre?.value ?? 'UNCLASSIFIED',
        confidence: serverResult.genre?.confidence ?? 0,
        rulesApplied: serverResult.genre?.rulesApplied ?? serverResult.rulesApplied ?? [],
        allScores: serverResult.genre?.allScores ?? [],
        isUnclassified: serverResult.isUnclassified,
      },
      themes: serverResult.themes ?? [],
      location: serverResult.location ?? null,
      rulesApplied: serverResult.rulesApplied ?? [],
      ruleDetails: serverResult.ruleDetails ?? {},
      overallConfidence: serverResult.overallConfidence ?? 0,
      algorithmicBreakdown: serverResult.algorithmicBreakdown,
    }
  }, [serverResult])

  const filteredEntriesList = useMemo(
    () => (selectedGenreFilter === 'ALL' ? entriesList : entriesList.filter(entry => entry.genre === selectedGenreFilter)),
    [entriesList, selectedGenreFilter]
  )

  useEffect(() => {
    if (selectedEntryId !== 'custom' && !filteredEntriesList.some(e => e.id === selectedEntryId)) {
      setHasExecuted(false)
      if (filteredEntriesList.length > 0) {
        const nextEntry = filteredEntriesList[0]
        setSelectedEntryId(nextEntry.id)
        setInputText(getEntryClassificationText(nextEntry))
        setInputTranscription(nextEntry.transcription || '')
        setSelectedTranslation(nextEntry.translation || '')
        setSelectedBisayaTranslation(nextEntry.bisayaTranslation || '')
      } else {
        setSelectedEntryId('custom')
        setInputText('')
        setInputTranscription('')
        setSelectedTranslation('')
        setSelectedBisayaTranslation('')
      }
    }
  }, [selectedGenreFilter, entriesList, selectedEntryId, filteredEntriesList])

  const eugenioCards = [
    {
      id: 'EUG-01',
      title: t('eug_myths_title'),
      description: <>{t('eug_myths_desc')}</>,
      tags: ['CREATION', 'DEITY', 'CELESTIAL'],
    },
    {
      id: 'EUG-04',
      title: t('eug_epics_title'),
      description: <>{t('eug_epics_desc')}</>,
      tags: ['HERO', 'QUEST', 'ANCESTORS'],
    },
    {
      id: 'EUG-03',
      title: t('eug_folktales_title'),
      description: <>{t('eug_folktales_desc')}</>,
      tags: ['ANIMAL', 'TRICKSTER', 'FABLE'],
    },
    {
      id: 'EUG-05',
      title: t('eug_gnomics_title'),
      description: <>{t('eug_gnomics_desc')}</>,
      tags: ['METAPHOR', 'WIT', 'ADVICE'],
    },
  ]

  const andresCards = [
    {
      num: '01',
      title: t('andres_01_title'),
      description: <>{t('andres_01_desc')}</>,
    },
    {
      num: '02',
      title: t('andres_02_title'),
      description: <>{t('andres_02_desc')}</>,
    },
    {
      num: '03',
      title: t('andres_03_title'),
      description: <>{t('andres_03_desc')}</>,
    },
    {
      num: '04',
      title: t('andres_04_title'),
      description: <>{t('andres_04_desc')}</>,
    },
    {
      num: '05',
      title: t('andres_05_title'),
      description: <>{t('andres_05_desc')}</>,
    },
    {
      num: '06',
      title: t('andres_06_title'),
      description: <>{t('andres_06_desc')}</>,
    },
  ]

  return (
    <div className="w-full bg-[var(--bg-main)] text-[var(--text-primary)]" style={{ minHeight: '100vh', fontFamily: 'Inter, sans-serif' }}>
      <div className="w-full px-6 md:px-8 py-8">

        {/* Top Header Section (Full Width, matches sidebar left edge) */}
        <div style={{ marginBottom: '32px' }}>
          {/* Header Path */}
          <div
            style={{
              fontSize: '11px',
              fontWeight: 700,
              color: 'var(--brand-accent)',
              letterSpacing: '0.1em',
              textTransform: 'uppercase',
              marginBottom: '8px'
            }}
          >
            {t('class_methodology_badge')}
          </div>

          {/* Page Title */}
          <h1
            style={{
              margin: '0 0 16px 0',
              fontSize: 'clamp(28px, 5vw, 44px)',
              fontWeight: 700,
              fontFamily: 'Cormorant Garamond, Georgia, serif',
              lineHeight: 1.1,
              color: 'var(--text-primary)'
            }}
          >
            {t('classification_rules_heading')}
          </h1>

          <p
            style={{
              fontSize: '14px',
              color: 'var(--text-secondary)',
              lineHeight: 1.6,
              margin: '0'
            }}
          >
            {t('classification_subtitle')}
          </p>
        </div>

        {/* Separator Line */}
        <hr style={{ border: 'none', borderTop: '1px solid var(--border-color)', margin: '32px 0 24px 0' }} />

        <div className="flex flex-col lg:flex-row gap-8">
          {/* RIGHT MAIN PANEL */}
          <main className="flex-1 pb-24">

            {/* Pink Divider Indicator */}
            <div
              style={{
                width: '32px',
                height: '4px',
                background: '#db2777',
                margin: '0 auto 24px auto'
              }}
            />

            {/* SECTION 1: EUGENIO TAXONOMY */}
            <section style={{ marginBottom: '60px', textAlign: 'center' }}>
              <h2
                style={{
                  margin: '0 0 12px 0',
                  fontSize: '32px',
                  fontWeight: 700,
                  fontFamily: 'Cormorant Garamond, Georgia, serif',
                  color: 'var(--text-primary)'
                }}
              >
                {t('class_eugenio_title')}
              </h2>
              <p
                style={{
                  fontSize: '13px',
                  color: 'var(--text-secondary)',
                  lineHeight: 1.6,
                  margin: '0 auto 32px auto',
                  textAlign: 'center'
                }}
              >
                {t('class_eugenio_desc')}
              </p>

              {/* Grid of Eugenio Cards */}
              <div
                className="grid grid-cols-1 md:grid-cols-2 gap-6"
                style={{
                  textAlign: 'left',
                  maxWidth: '1000px',
                  margin: '0 auto'
                }}
              >
                {eugenioCards.map(card => (
                  <div
                    key={card.id}
                    className="stagger-item card-hover"
                    style={{
                      background: 'var(--bg-surface)',
                      border: '1px solid #8F000D',
                      borderRadius: '0px',
                      padding: '24px',
                      display: 'flex',
                      flexDirection: 'column',
                      justifyContent: 'space-between',
                      minHeight: '160px',
                      boxShadow: '0 4px 6px -1px rgba(0, 0, 0, 0.05)'
                    }}
                  >
                    <div>
                      {/* Header Row */}
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '12px' }}>
                        <h3
                          style={{
                            margin: 0,
                            fontSize: '22px',
                            fontWeight: 700,
                            fontFamily: 'Cormorant Garamond, Georgia, serif',
                            color: 'var(--text-primary)'
                          }}
                        >
                          {card.title}
                        </h3>
                        <span
                          style={{
                            background: '#18181b',
                            color: '#ffffff',
                            fontSize: '10.5px',
                            fontWeight: 700,
                            padding: '3px 8px',
                            borderRadius: '12px',
                            fontFamily: 'monospace'
                          }}
                        >
                          {card.id}
                        </span>
                      </div>

                      {/* Description */}
                      <p
                        style={{
                          margin: '0 0 16px 0',
                          fontSize: '13px',
                          color: 'var(--text-secondary)',
                          lineHeight: 1.5,
                          fontStyle: 'italic',
                          maxWidth: 'none'
                        }}
                      >
                        {card.description}
                      </p>
                    </div>

                    {/* Tag Badges */}
                    <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                      {card.tags.map(tag => (
                        <span
                          key={tag}
                          style={{
                            background: '#fee2e2',
                            color: 'var(--brand-accent)',
                            fontSize: '10.5px',
                            fontWeight: 800,
                            padding: '2px 8px',
                            borderRadius: '2px',
                            letterSpacing: '0.05em'
                          }}
                        >
                          {tag}
                        </span>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            </section>

            {/* SECTION 2: ANDRES THEMATIC GRID */}
            <section style={{ marginBottom: '60px' }}>

              {/* Header with Horizontal Lines */}
              <div style={{ display: 'flex', alignItems: 'center', margin: '0 0 12px 0' }}>
                <div style={{ flex: 1, height: '1px', background: 'var(--border-color)' }} />
                <h2
                  style={{
                    margin: '0 24px',
                    fontSize: '32px',
                    fontWeight: 700,
                    fontFamily: 'Cormorant Garamond, Georgia, serif',
                    color: 'var(--text-primary)',
                    textAlign: 'center'
                  }}
                >
                  {t('class_andres_title')}
                </h2>
                <div style={{ flex: 1, height: '1px', background: 'var(--border-color)' }} />
              </div>

              <p
                style={{
                  fontSize: '13px',
                  color: 'var(--text-secondary)',
                  lineHeight: 1.6,
                  margin: '0 auto 32px auto',
                  textAlign: 'center'
                }}
              >
                {t('class_andres_desc')}
              </p>

              {/* Grid of Andres Cards */}
              <div
                className="grid grid-cols-1 md:grid-cols-3 gap-6"
              >
                {andresCards.map(card => (
                  <div
                    key={card.num}
                    className="stagger-item card-hover"
                    style={{
                      background: 'var(--bg-surface)',
                      border: '1px solid var(--border-color)',
                      borderLeft: '4px solid #f1b80d',
                      borderRadius: '0px',
                      padding: '20px',
                      boxShadow: '0 4px 6px -1px rgba(0, 0, 0, 0.02)'
                    }}
                  >
                    <h3
                      style={{
                        margin: '0 0 8px 0',
                        fontSize: '14px',
                        fontWeight: 700,
                        color: 'var(--brand-accent)',
                        fontFamily: 'Inter, sans-serif'
                      }}
                    >
                      {card.num}: {card.title}
                    </h3>
                    <p
                      style={{
                        margin: 0,
                        fontSize: '12px',
                        color: 'var(--text-secondary)',
                        lineHeight: 1.5
                      }}
                    >
                      {card.description}
                    </p>
                  </div>
                ))}
              </div>
            </section>

            {/* SECTION 3: CLASSIFICATION ENGINE & ALGORITHMIC ARCHITECTURE */}
            <section
              className="p-5 sm:p-8 md:p-10"
              style={{
                background: '#18181b',
                color: '#e2e8f0',
                borderRadius: '0px',
                marginBottom: '60px',
                boxShadow: '0 10px 15px -3px rgba(0, 0, 0, 0.3)'
              }}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: '16px', marginBottom: '12px' }}>
                <div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '8px' }}>
                    <span style={{ fontSize: '10px', fontWeight: 800, color: '#f1b80d', letterSpacing: '0.08em', textTransform: 'uppercase' }}>
                      {t('class_engine_badge')}
                    </span>
                    <span
                      onClick={() => setIsDefenseMode(prev => !prev)}
                      style={{ fontSize: '10.5px', background: 'rgba(16, 185, 129, 0.15)', color: '#10b981', border: '1px solid rgba(16, 185, 129, 0.3)', padding: '2px 8px', borderRadius: '4px', fontWeight: 700, cursor: 'pointer', userSelect: 'none' }}
                      title="Hybrid ML & Rules"
                    >
                      {t('class_engine_defense_pill')}
                    </span>
                  </div>
                  <h2
                    style={{
                      margin: '0 0 10px 0',
                      fontSize: '32px',
                      fontWeight: 700,
                      fontFamily: 'Cormorant Garamond, Georgia, serif',
                      color: '#ffffff'
                    }}
                  >
                    {t('class_engine_title')}
                  </h2>
                </div>

                {/* Benchmark Trigger Button for Panel Defense (Only shown in defense mode) */}
                {isDefenseMode && (
                  <button
                    type="button"
                    onClick={() => setShowBenchmarkModal(true)}
                    className="btn-anim"
                    style={{
                      padding: '8px 14px',
                      background: '#27272a',
                      border: '1px solid #3f3f46',
                      borderRadius: '6px',
                      color: '#a1a1aa',
                      fontSize: '11px',
                      fontWeight: 600,
                      letterSpacing: '0.02em',
                      cursor: 'pointer',
                      display: 'flex',
                      alignItems: 'center',
                      gap: '6px',
                      transition: 'all 0.2s ease',
                    }}
                    title={t('class_btn_benchmark')}
                  >
                    <span>📊</span>
                    <span>{t('class_btn_benchmark')}</span>
                  </button>
                )}
              </div>

              <p
                style={{
                  fontSize: '13px',
                  color: '#a1a1aa',
                  lineHeight: 1.6,
                  maxWidth: '780px',
                  margin: '0 0 28px 0'
                }}
              >
                {t('class_engine_desc')}
              </p>

              {/* Diagram Flow Container */}
              <div
                style={{
                  display: 'flex',
                  flexDirection: 'row',
                  flexWrap: 'wrap',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: '24px',
                  background: '#121214',
                  border: '1px solid #2d2d34',
                  padding: '32px 24px',
                  borderRadius: '8px'
                }}
              >
                {/* 1. Raw Input Block */}
                <div
                  style={{
                    display: 'flex',
                    flexDirection: 'column',
                    alignItems: 'center',
                    gap: '14px',
                    flex: '1 1 200px',
                    textAlign: 'center'
                  }}
                >
                  {/* Gold Document Icon */}
                  <div
                    style={{
                      width: '56px',
                      height: '56px',
                      background: '#2a2a30',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      borderRadius: '10px'
                    }}
                  >
                    <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="#f1b80d" strokeWidth="2.5">
                      <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
                      <polyline points="14 2 14 8 20 8" />
                      <line x1="16" y1="13" x2="8" y2="13" />
                      <line x1="16" y1="17" x2="8" y2="17" />
                      <polyline points="10 9 9 9 8 9" />
                    </svg>
                  </div>

                  <div>
                    <div style={{ fontSize: '13px', fontWeight: 700, color: '#ffffff', marginBottom: '2px' }}>{t('diag_step_1_title')}</div>
                    <div style={{ fontSize: '10.5px', color: '#a1a1aa', fontWeight: 800, letterSpacing: '0.05em' }}>{t('diag_step_1_sub')}</div>
                  </div>

                  {/* Choose Genre to Classify Dropdown */}
                  <div style={{ width: '100%', maxWidth: '220px', textAlign: 'left' }}>
                    <label style={{ fontSize: '10.5px', fontWeight: 800, color: '#a1a1aa', letterSpacing: '0.05em', display: 'block', marginBottom: '4px' }}>
                      {t('diag_genre_filter')}
                    </label>
                    <select
                      aria-label={t('diag_genre_filter')}
                      value={selectedGenreFilter}
                      onChange={(e) => {
                        setSelectedGenreFilter(e.target.value)
                        setHasExecuted(false)
                      }}
                      className="input-anim"
                      style={{
                        width: '100%',
                        background: '#09090b',
                        border: '1px solid #1e1e24',
                        color: '#e2e8f0',
                        fontSize: '11px',
                        padding: '6px 10px',
                        outline: 'none',
                        borderRadius: '4px',
                        fontFamily: 'Inter, sans-serif',
                        cursor: 'pointer'
                      }}
                    >
                      <option value="ALL">{t('diag_all_genres')}</option>
                      {Array.from(new Set(entriesList.map(e => e.genre).filter(Boolean))).map(g => (
                        <option key={g} value={g}>{genreTitle(g)}</option>
                      ))}
                    </select>
                  </div>

                  {/* Select Narrative Entry Dropdown */}
                  <div style={{ width: '100%', maxWidth: '220px', textAlign: 'left' }}>
                    <label style={{ fontSize: '10.5px', fontWeight: 800, color: '#a1a1aa', letterSpacing: '0.05em', display: 'block', marginBottom: '4px' }}>
                      {t('diag_select_from_archive')}
                    </label>
                    <select
                      aria-label={t('diag_select_from_archive')}
                      value={selectedEntryId}
                      onChange={(e) => {
                        const entryId = e.target.value
                        setSelectedEntryId(entryId)
                        setHasExecuted(false)
                        setServerResult(null)
                        setTranslationEdited(false)
                        setUsedTranslation(null)
                        if (entryId === 'custom') {
                          // Start from an empty text box; translations follow automatically
                          setInputText('')
                          setInputTranscription('')
                          setSelectedTranslation('')
                          setSelectedBisayaTranslation('')
                        } else {
                          const found = entriesList.find(entry => entry.id === entryId)
                          if (found) {
                            setInputText(getEntryClassificationText(found))
                            setInputTranscription(found.transcription || '')
                            setSelectedTranslation(found.translation || '')
                            setSelectedBisayaTranslation(found.bisayaTranslation || '')
                          }
                        }
                      }}
                      style={{
                        width: '100%',
                        background: '#09090b',
                        border: '1px solid #1e1e24',
                        color: '#e2e8f0',
                        fontSize: '11px',
                        padding: '6px 10px',
                        outline: 'none',
                        borderRadius: '4px',
                        fontFamily: 'Inter, sans-serif',
                        cursor: 'pointer'
                      }}
                    >
                      <option value="custom">{t('diag_custom_text')}</option>
                      {filteredEntriesList.map(entry => (
                        <option key={entry.id} value={entry.id}>
                          {entry.title}
                        </option>
                      ))}
                    </select>
                  </div>

                  {/* Custom text: Manobo input box (translations appear below the diagram) */}
                  {customMode ? (
                    <div style={{ width: '100%', maxWidth: '220px', textAlign: 'left' }}>
                      <label htmlFor="custom-manobo" style={{ fontSize: '10.5px', fontWeight: 800, color: '#a1a1aa', letterSpacing: '0.05em', display: 'block', marginBottom: '4px' }}>
                        MANOBO TEXT (TYPE OR PASTE)
                      </label>
                      <textarea
                        id="custom-manobo"
                        value={inputTranscription}
                        onChange={e => {
                          setInputTranscription(e.target.value)
                          setHasExecuted(false)
                          setServerResult(null)
                        }}
                        placeholder="Type or paste Agusan Manobo text…"
                        rows={7}
                        style={{ width: '100%', background: '#09090b', border: '1px solid #1e1e24', color: '#f1b80d', fontFamily: 'monospace', fontSize: '11px', lineHeight: 1.4, padding: '10px 12px', borderRadius: '4px', resize: 'vertical', outline: 'none' }}
                      />
                      <div style={{ fontSize: '10.5px', color: '#a1a1aa', marginTop: '4px', lineHeight: 1.4 }}>
                        English and Bisaya (Cebuano) are translated automatically below the diagram.
                      </div>
                    </div>
                  ) : (
                    <div
                      style={{
                        background: '#09090b',
                        padding: '12px 16px',
                        borderRadius: '4px',
                        border: '1px solid #1e1e24',
                        width: '100%',
                        maxWidth: '220px',
                        minHeight: '120px',
                        maxHeight: '220px',
                        overflowY: 'auto',
                        textAlign: 'left',
                        fontSize: '11px',
                        lineHeight: '1.4'
                      }}
                    >
                      {inputTranscription && (
                        <div style={{ marginBottom: '10px' }}>
                          <div style={{ fontSize: '8px', color: '#a1a1aa', fontWeight: 800, letterSpacing: '0.05em', marginBottom: '4px' }}>
                            {t('diag_manobo_narrative')}
                          </div>
                          <div style={{ color: '#f1b80d', fontFamily: 'monospace', whiteSpace: 'pre-wrap' }}>
                            {inputTranscription}
                          </div>
                        </div>
                      )}
                      {!inputTranscription && (
                        <div style={{ color: '#a1a1aa', fontStyle: 'italic', textAlign: 'center', marginTop: '30px' }}>
                          {t('diag_no_text_loaded')}
                        </div>
                      )}
                    </div>
                  )}

                  {/* Action Button: Run Rule & Machine Learning Classification */}
                  <button
                    type="button"
                    onClick={async () => {
                      setIsAnalyzing(true)
                      setUsedTranslation({
                        source: !customMode ? 'ARCHIVE' : translationEdited ? 'EDITED' : 'AUTOMATIC',
                        coverage: customMode && !translationEdited ? autoEn.result?.coverage?.coverage ?? null : null,
                      })
                      setHasExecuted(false)
                      setServerResult(null) // a failed request must not leave the previous entry's result on screen
                      {
                        const e = !customMode ? entriesList.find(x => x.id === selectedEntryId) : null
                        setReportSubject({
                          kind: customMode ? 'CUSTOM' : 'ARCHIVE',
                          title: e?.title || '',
                          recordedGenre: e?.genre ?? null,
                          transcription: inputTranscription,
                          english: selectedTranslation,
                          englishOrigin: !selectedTranslation.trim() ? 'NONE' : !customMode ? 'ARCHIVE' : translationEdited ? 'EDITED' : 'AUTOMATIC',
                          bisaya: selectedBisayaTranslation,
                          bisayaOrigin: !selectedBisayaTranslation.trim() ? 'NONE' : customMode ? 'AUTOMATIC' : 'ARCHIVE',
                          audio: customMode ? (localAudio ? { url: localAudio.url, name: localAudio.name, local: true } : null) : e?.audioFile ? { url: e.audioFile } : null,
                          transcriptionSource: e?.transcriptionSource ?? null,
                        })
                      }
                      setAnalysisPhase(1)
                      setAnalysisProgress(20)

                      // Stage transitions for clear visual progress
                      const p1 = setTimeout(() => {
                        setAnalysisPhase(2)
                        setAnalysisProgress(55)
                      }, 400)
                      const p2 = setTimeout(() => {
                        setAnalysisPhase(3)
                        setAnalysisProgress(88)
                      }, 900)

                      const startTime = Date.now()
                      const minDuration = 1400

                      try {
                        const activeEntry = selectedEntryId !== 'custom' ? entriesList.find(e => e.id === selectedEntryId) : null
                        const res = await fetch('/api/classify', {
                          method: 'POST',
                          headers: { 'Content-Type': 'application/json' },
                          // The first request after a server cold start loads and trains the models, so allow a minute
                          signal: AbortSignal.timeout(60000),
                          body: JSON.stringify({
                            text: inputText,
                            additionalContext: inputTranscription,
                            content: inputText,
                            transcription: inputTranscription,
                            translation: selectedTranslation,
                            bisayaTranslation: selectedBisayaTranslation,
                            lang: language,
                            explainEntryId: activeEntry?.id,
                            title: activeEntry?.title,
                            manoboTitle: activeEntry?.manoboTitle,
                            englishTitle: activeEntry?.englishTitle,
                            communityLocation: activeEntry?.communityLocation,
                            municipality: activeEntry?.municipality,
                            barangay: activeEntry?.barangay,
                          }),
                        })
                        if (res.ok) {
                          const data = await res.json()
                          setServerResult(data.result || data)
                        }
                      } catch (err) {
                        console.error('Classification API error:', err)
                      } finally {
                        const elapsed = Date.now() - startTime
                        if (elapsed < minDuration) {
                          await new Promise(resolve => setTimeout(resolve, minDuration - elapsed))
                        }
                        clearTimeout(p1)
                        clearTimeout(p2)
                        setAnalysisProgress(100)
                        setHasExecuted(true)
                        setIsAnalyzing(false)
                      }
                    }}
                    disabled={isAnalyzing || (!inputText && !inputTranscription) || englishPending}
                    title={englishPending ? 'Waiting for the automatic English translation…' : undefined}
                    className="btn-anim"
                    style={{
                      width: '100%',
                      maxWidth: '220px',
                      padding: '10px 14px',
                      background: isAnalyzing
                        ? '#27272a'
                        : 'linear-gradient(135deg, var(--primary-red, #8F000D), var(--primary-red-dark, #5c000a))',
                      color: '#ffffff',
                      border: 'none',
                      borderRadius: '6px',
                      fontWeight: 700,
                      fontSize: '11px',
                      letterSpacing: '0.04em',
                      cursor: isAnalyzing ? 'wait' : 'pointer',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      gap: '8px',
                      boxShadow: isAnalyzing ? 'none' : '0 4px 12px rgba(143, 0, 13, 0.35)',
                      transition: 'all 0.2s ease',
                      marginTop: '4px',
                    }}
                  >
                    {isAnalyzing ? (
                      <>
                        <div
                          className="animate-spin"
                          style={{
                            width: '13px',
                            height: '13px',
                            border: '2px solid rgba(255, 255, 255, 0.25)',
                            borderTopColor: '#ffffff',
                            borderRadius: '50%',
                            flexShrink: 0,
                          }}
                        />
                        <span>{t('diag_btn_analyzing')}</span>
                      </>
                    ) : (
                      <>
                        <span>⚡</span>
                        <span>{t('diag_btn_analyze')}</span>
                      </>
                    )}
                  </button>

                </div>

                {/* Arrow */}
                <div aria-hidden="true" className="flex justify-center items-center text-[#71717a] text-xl my-2 md:my-0">
                  <span className="hidden md:inline">→</span>
                  <span className="inline md:hidden">↓</span>
                </div>

                {/* 2. Rule Matcher Block */}
                <div
                  style={{
                    display: 'flex',
                    flexDirection: 'column',
                    alignItems: 'center',
                    gap: '14px',
                    flex: '1 1 200px',
                    textAlign: 'center'
                  }}
                >
                  {/* Red Rule Chart Icon */}
                  <div
                    style={{
                      width: '56px',
                      height: '56px',
                      background: '#361416',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      borderRadius: '10px'
                    }}
                  >
                    <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="#ef4444" strokeWidth="2.5">
                      <rect x="3" y="3" width="18" height="18" rx="2" ry="2" />
                      <line x1="9" y1="9" x2="15" y2="9" />
                      <line x1="9" y1="13" x2="15" y2="13" />
                      <line x1="9" y1="17" x2="13" y2="17" />
                    </svg>
                  </div>

                  <div>
                    <div style={{ fontSize: '13px', fontWeight: 700, color: '#ffffff', marginBottom: '2px' }}>{t('diag_step_2_title')}</div>
                    <div style={{ fontSize: '10.5px', color: '#a1a1aa', fontWeight: 800, letterSpacing: '0.05em' }}>{t('diag_step_2_sub')}</div>
                  </div>

                  {/* Rules list with confidence-tiered indicators + matched evidence */}
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '6px', width: '100%', maxWidth: '220px', minHeight: '80px', justifyContent: 'center' }}>
                    {isAnalyzing ? (
                      <div
                        style={{
                          display: 'flex',
                          flexDirection: 'column',
                          alignItems: 'center',
                          justifyContent: 'center',
                          width: '100%',
                          minHeight: '140px',
                          background: 'rgba(143, 0, 13, 0.12)',
                          border: '1px solid rgba(239, 68, 68, 0.45)',
                          borderRadius: '6px',
                          padding: '16px 12px',
                          textAlign: 'center',
                          gap: '10px',
                        }}
                      >
                        <div style={{ position: 'relative', width: '36px', height: '36px', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                          <div
                            className="animate-ping"
                            style={{
                              position: 'absolute',
                              width: '32px',
                              height: '32px',
                              borderRadius: '50%',
                              background: 'rgba(239, 68, 68, 0.4)',
                            }}
                          />
                          <div
                            style={{
                              width: '28px',
                              height: '28px',
                              borderRadius: '50%',
                              background: '#8F000D',
                              display: 'flex',
                              alignItems: 'center',
                              justifyContent: 'center',
                              color: '#ffffff',
                              fontSize: '13px',
                              zIndex: 2,
                              boxShadow: '0 0 12px rgba(239, 68, 68, 0.7)',
                            }}
                          >
                            ⚡
                          </div>
                        </div>

                        <div style={{ width: '100%' }}>
                          <div style={{ fontSize: '10.5px', fontWeight: 700, color: '#ef4444', marginBottom: '6px', lineHeight: 1.3 }}>
                            {analysisPhase === 1
                              ? t('diag_analyzing_step_1')
                              : analysisPhase === 2
                                ? t('diag_analyzing_step_2')
                                : t('diag_analyzing_step_3')}
                          </div>
                          <div style={{ width: '100%', height: '4px', background: '#27272a', borderRadius: '2px', overflow: 'hidden' }}>
                            <div
                              style={{
                                height: '100%',
                                width: `${analysisProgress}%`,
                                background: 'linear-gradient(90deg, #ef4444, #f59e0b)',
                                borderRadius: '2px',
                                transition: 'width 0.4s ease-in-out',
                              }}
                            />
                          </div>
                        </div>
                      </div>
                    ) : !hasExecuted ? (
                      <div
                        style={{
                          display: 'flex',
                          flexDirection: 'column',
                          alignItems: 'center',
                          justifyContent: 'center',
                          width: '100%',
                          minHeight: '140px',
                          background: '#09090b',
                          border: '1px dashed #27272a',
                          borderRadius: '6px',
                          padding: '18px 14px',
                          textAlign: 'center',
                          gap: '6px',
                        }}
                      >
                        <span style={{ fontSize: '20px' }}>📖</span>
                        <div style={{ fontSize: '11px', fontWeight: 700, color: '#e4e4e7' }}>{t('diag_waiting_title')}</div>
                        <p style={{ fontSize: '10.5px', color: '#a1a1aa', margin: 0, lineHeight: 1.4 }}>
                          {t('diag_waiting_desc')}
                        </p>
                      </div>
                    ) : !serverResult ? (
                      <div style={{ padding: '18px 14px', textAlign: 'center', border: '1px dashed #7f1d1d', borderRadius: '6px', background: '#09090b' }}>
                        <div style={{ fontSize: '11px', fontWeight: 700, color: '#f87171' }}>{t('diag_server_error_title')}</div>
                      </div>
                    ) : classificationResult.rulesApplied.length > 0 ? (
                      classificationResult.rulesApplied.map(ruleId => {
                        const rule = serverResult?.ruleNames?.[ruleId]
                        const detail = classificationResult.ruleDetails[ruleId]
                        const pct = Math.round((detail?.confidence || 0) * 100)
                        const { tier, color } = getConfidenceTier(pct, t)
                        const evidence = (detail?.matched || []).slice(0, 2).map(m => m.term).join(', ')
                        return (
                          <div
                            key={ruleId}
                            style={{
                              background: '#1e1e24',
                              padding: '8px 12px',
                              borderRadius: '4px',
                              fontSize: '11px',
                              fontWeight: 500,
                            }}
                          >
                            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px' }}>
                              <span style={{ color: '#a1a1aa', textAlign: 'left' }}>
                                {rule ? rule.name : ruleId}
                              </span>
                              <div
                                title={`${pct}%`}
                                style={{
                                  width: '14px',
                                  height: '14px',
                                  borderRadius: '50%',
                                  background: tier === 'weak' ? 'transparent' : color,
                                  border: tier === 'weak' ? `1.5px dashed ${color}` : 'none',
                                  display: 'flex',
                                  flexShrink: 0,
                                  alignItems: 'center',
                                  justifyContent: 'center',
                                }}
                              >
                                {tier !== 'weak' && (
                                  <svg width="9" height="9" viewBox="0 0 24 24" fill="none" stroke="#121214" strokeWidth="4">
                                    <polyline points="20 6 9 17 4 12" />
                                  </svg>
                                )}
                              </div>
                            </div>
                            {evidence && (
                              <div style={{ marginTop: '4px', fontSize: '10.5px', color: '#a1a1aa', textAlign: 'left', fontStyle: 'italic' }}>
                                {t('diag_detected_evidence')} &ldquo;{evidence}&rdquo;
                              </div>
                            )}
                          </div>
                        )
                      })
                    ) : (
                      <div style={{ fontSize: '11px', color: '#a1a1aa', fontStyle: 'italic', textAlign: 'center' }}>
                        {t('diag_no_rules_matched')}
                      </div>
                    )}
                  </div>
                </div>

                {/* Arrow */}
                <div aria-hidden="true" className="flex justify-center items-center text-[#71717a] text-xl my-2 md:my-0">
                  <span className="hidden md:inline">→</span>
                  <span className="inline md:hidden">↓</span>
                </div>

                {/* 3. Identified Result Panel */}
                <div
                  style={{
                    flex: '1.2 1 240px',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: '20px',
                    minWidth: '220px'
                  }}
                >
                  {isAnalyzing ? (
                    <div
                      style={{
                        display: 'flex',
                        flexDirection: 'column',
                        justifyContent: 'center',
                        width: '100%',
                        minHeight: '200px',
                        background: '#09090b',
                        border: '1px solid #27272a',
                        borderRadius: '6px',
                        padding: '20px 16px',
                        gap: '14px',
                      }}
                    >
                      <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                        <div
                          className="animate-spin"
                          style={{
                            width: '16px',
                            height: '16px',
                            border: '2px solid rgba(239, 68, 68, 0.25)',
                            borderTopColor: '#ef4444',
                            borderRadius: '50%',
                            flexShrink: 0,
                          }}
                        />
                        <span style={{ fontSize: '11px', fontWeight: 700, color: '#e4e4e7' }}>
                          {t('diag_analyzing_calc')}
                        </span>
                      </div>

                      {/* Shimmer skeleton lines */}
                      <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                        <div style={{ width: '40%', height: '10px', background: '#27272a', borderRadius: '3px' }} className="animate-pulse" />
                        <div style={{ width: '75%', height: '22px', background: '#27272a', borderRadius: '4px' }} className="animate-pulse" />
                        <div style={{ width: '100%', height: '4px', background: '#1e1e24', borderRadius: '2px', overflow: 'hidden' }}>
                          <div style={{ height: '100%', width: `${analysisProgress}%`, background: '#ef4444', transition: 'width 0.4s ease' }} />
                        </div>
                      </div>

                      <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', marginTop: '4px' }}>
                        <div style={{ width: '35%', height: '10px', background: '#27272a', borderRadius: '3px' }} className="animate-pulse" />
                        <div style={{ width: '60%', height: '18px', background: '#27272a', borderRadius: '4px' }} className="animate-pulse" />
                      </div>
                    </div>
                  ) : !hasExecuted ? (
                    <div
                      style={{
                        display: 'flex',
                        flexDirection: 'column',
                        alignItems: 'center',
                        justifyContent: 'center',
                        width: '100%',
                        minHeight: '200px',
                        background: '#09090b',
                        border: '1px dashed #27272a',
                        borderRadius: '6px',
                        padding: '24px 16px',
                        textAlign: 'center',
                        gap: '8px',
                      }}
                    >
                      <span style={{ fontSize: '24px' }}>📊</span>
                      <div style={{ fontSize: '12px', fontWeight: 700, color: '#e4e4e7' }}>{t('diag_ready_title')}</div>
                      <p style={{ fontSize: '10px', color: '#a1a1aa', margin: 0, maxWidth: '210px', lineHeight: 1.5 }}>
                        {t('diag_ready_desc')}
                      </p>
                    </div>
                  ) : !serverResult ? (
                    <div
                      style={{
                        display: 'flex',
                        flexDirection: 'column',
                        alignItems: 'center',
                        justifyContent: 'center',
                        width: '100%',
                        minHeight: '200px',
                        background: '#09090b',
                        border: '1px dashed #7f1d1d',
                        borderRadius: '6px',
                        padding: '24px 16px',
                        textAlign: 'center',
                        gap: '8px',
                      }}
                    >
                      <span style={{ fontSize: '24px' }}>⚠️</span>
                      <div style={{ fontSize: '12px', fontWeight: 700, color: '#f87171' }}>{t('diag_server_error_title')}</div>
                      <p style={{ fontSize: '10px', color: '#a1a1aa', margin: 0, maxWidth: '210px', lineHeight: 1.5 }}>
                        {t('diag_server_error_desc')}
                      </p>
                    </div>
                  ) : (
                    <>
                      {/* Genre Identified — always shown, since a top genre always exists */}
                      {(() => {
                        const localPct = Math.round(classificationResult.genre.confidence * 100)
                        const activePct = serverResult ? Math.round(serverResult.overallConfidence * 100) : localPct
                        const { color, label } = getConfidenceTier(activePct, t)
                        return (
                          <div>
                            <div style={{ display: 'flex', alignItems: 'center', gap: '4px', fontSize: '10.5px', fontWeight: 800, color: '#a1a1aa', letterSpacing: '0.08em', marginBottom: '6px' }}>
                              <span>→</span>
                              <span>{t('diag_res_genre')}</span>
                            </div>
                            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', marginBottom: '6px' }}>
                              <span style={{ fontSize: '18px', fontWeight: 700, color: '#ffffff' }}>
                                {genreTitle(serverResult?.genre?.value || classificationResult.genre.value)}
                              </span>
                              <span style={{ fontSize: '15px', fontWeight: 700, color }}>
                                {activePct}%
                              </span>
                            </div>
                            {serverResult && (
                              <div style={{ display: 'flex', gap: '6px', alignItems: 'center', marginBottom: '8px', flexWrap: 'wrap' }}>
                                <span
                                  style={{
                                    fontSize: '10.5px',
                                    fontWeight: 700,
                                    padding: '2px 6px',
                                    borderRadius: '4px',
                                    background: serverResult.predictionSource === 'RULE_BASED'
                                      ? 'rgba(245, 158, 11, 0.2)'
                                      : 'rgba(16, 185, 129, 0.2)',
                                    color: serverResult.predictionSource === 'RULE_BASED'
                                      ? '#f59e0b'
                                      : '#10b981',
                                  }}
                                >
                                  {serverResult.predictionSource} ({serverResult.modelVersion || 'unversioned'})
                                </span>
                                {/* The prediction itself is never "validated": only a human reviewer confirms a genre */}
                                {selectedEntryId !== 'custom' ? (
                                  <span style={{ fontSize: '10.5px', fontWeight: 700, padding: '2px 6px', borderRadius: '4px', background: 'rgba(148, 163, 184, 0.18)', color: '#cbd5e1' }}>
                                    Archive entry · recorded genre: {(() => { const g = entriesList.find(e => e.id === selectedEntryId)?.genre; return g ? genreTitle(g) : '—' })()}
                                  </span>
                                ) : serverResult.isUncertain ? (
                                  <span style={{ fontSize: '10.5px', fontWeight: 700, padding: '2px 6px', borderRadius: '4px', background: 'rgba(239, 68, 68, 0.2)', color: '#ef4444' }}>
                                    ⚠️ Flagged for Review
                                  </span>
                                ) : (
                                  <span style={{ fontSize: '10.5px', fontWeight: 700, padding: '2px 6px', borderRadius: '4px', background: 'rgba(148, 163, 184, 0.18)', color: '#cbd5e1' }}>
                                    Machine prediction · not reviewed by a human
                                  </span>
                                )}
                              </div>
                            )}
                            {serverResult?.explanation?.text && (
                              <div style={{ marginTop: '8px', marginBottom: '8px', padding: '12px 14px', background: 'rgba(16, 185, 129, 0.08)', border: '1px solid rgba(16, 185, 129, 0.3)', borderRadius: '6px' }}>
                                <div style={{ fontSize: '10px', fontWeight: 800, color: '#34d399', marginBottom: '6px', display: 'flex', alignItems: 'center', gap: '4px' }}>
                                  <span>🧠</span>
                                  <span>WHY THIS GENRE? · EXPLAINABLE AI</span>
                                </div>
                                <div style={{ fontSize: '12.5px', color: '#e4e4e7', lineHeight: 1.6 }}>
                                  {serverResult.explanation.text}
                                </div>
                                <div style={{ fontSize: '10px', color: '#a1a1aa', marginTop: '6px', fontStyle: 'italic' }}>
                                  {serverResult.explanation.source === 'gemini'
                                    ? "Written by AI"
                                    : "Generated from the system's own evidence (matched rules, learned words, similar verified entries)."}
                                </div>
                              </div>
                            )}
                            <div style={{ height: '4px', background: '#27272a', borderRadius: '2px', overflow: 'hidden', marginBottom: '6px' }}>
                              <div style={{ height: '100%', width: `${activePct}%`, background: color, borderRadius: '2px', transition: 'width 0.3s ease' }} />
                            </div>
                            <span style={{ fontSize: '10.5px', fontWeight: 700, color, letterSpacing: '0.04em' }}>{label.toUpperCase()}</span>
                            {serverResult?.scoreCard && (
                              <button
                                type="button"
                                onClick={() => document.getElementById('classification-report')?.scrollIntoView({ behavior: 'smooth', block: 'start' })}
                                style={{ display: 'block', marginTop: '10px', background: 'transparent', border: '1px solid #3f3f46', color: '#e4e4e7', borderRadius: '4px', fontSize: '11px', fontWeight: 700, padding: '5px 10px', cursor: 'pointer' }}
                              >
                                ↓ Full report: scores, evidence, words, recording
                              </button>
                            )}
                          </div>
                        )
                      })()}

                      {/* Theme Identified */}
                      {classificationResult.themes.length > 0 ? (() => {
                        const pct = Math.round(classificationResult.themes[0].confidence * 100)
                        const { color, label } = getConfidenceTier(pct, t)
                        return (
                          <div>
                            <div style={{ display: 'flex', alignItems: 'center', gap: '4px', fontSize: '10.5px', fontWeight: 800, color: '#a1a1aa', letterSpacing: '0.08em', marginBottom: '6px' }}>
                              <span>→</span>
                              <span>{t('diag_res_theme')}</span>
                            </div>
                            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', marginBottom: '6px' }}>
                              <span style={{ fontSize: '18px', fontWeight: 700, color: '#ffffff' }}>
                                {formatName(classificationResult.themes[0].value)}
                              </span>
                              <span style={{ fontSize: '15px', fontWeight: 700, color }}>
                                {pct}%
                              </span>
                            </div>
                            <div style={{ height: '4px', background: '#27272a', borderRadius: '2px', overflow: 'hidden', marginBottom: '6px' }}>
                              <div style={{ height: '100%', width: `${pct}%`, background: color, borderRadius: '2px', transition: 'width 0.3s ease' }} />
                            </div>
                            <span style={{ fontSize: '10.5px', fontWeight: 700, color, letterSpacing: '0.04em' }}>{label.toUpperCase()}</span>
                          </div>
                        )
                      })() : (
                        <div>
                          <div style={{ display: 'flex', alignItems: 'center', gap: '4px', fontSize: '10.5px', fontWeight: 800, color: '#a1a1aa', letterSpacing: '0.08em', marginBottom: '6px' }}>
                            <span>→</span>
                            <span>{t('diag_res_theme')}</span>
                          </div>
                          <div style={{ fontSize: '13px', color: '#a1a1aa', fontStyle: 'italic' }}>
                            {t('diag_res_no_theme')}
                          </div>
                        </div>
                      )}

                      {/* Location Identified: shown with the basis it came from (a location recorded with the entry is not a prediction, so no score is shown) */}
                      {serverResult?.locationResolution ? (
                        <div data-testid="headline-location">
                          <div style={{ display: 'flex', alignItems: 'center', gap: '4px', fontSize: '10px', fontWeight: 800, color: '#a1a1aa', letterSpacing: '0.08em', marginBottom: '6px' }}>
                            <span>→</span>
                            <span>{t('diag_res_location')}</span>
                          </div>
                          <div style={{ fontSize: '16px', fontWeight: 700, color: serverResult.locationResolution.basis === 'NOT_IDENTIFIED' ? '#a1a1aa' : '#ffffff', marginBottom: '4px' }}>
                            {serverResult.locationResolution.label}
                          </div>
                          <span style={{ fontSize: '10.5px', fontWeight: 700, color: '#cbd5e1' }}>
                            {({ TEXT_MENTION: 'NAMED IN THE TEXT', RECORDED_METADATA: 'RECORDED WITH THE ENTRY (NOT PREDICTED)', SOURCE_DOCUMENT: 'NAMED IN THE SOURCE CITATION', NOT_IDENTIFIED: 'NOT IDENTIFIED' } as Record<string, string>)[serverResult.locationResolution.basis] || serverResult.locationResolution.basis}
                          </span>
                        </div>
                      ) : (
                        <div>
                          <div style={{ display: 'flex', alignItems: 'center', gap: '4px', fontSize: '10px', fontWeight: 800, color: '#a1a1aa', letterSpacing: '0.08em', marginBottom: '6px' }}>
                            <span>→</span>
                            <span>{t('diag_res_location')}</span>
                          </div>
                          <div style={{ fontSize: '13px', color: '#a1a1aa', fontStyle: 'italic' }}>
                            {t('diag_res_no_location')}
                          </div>
                        </div>
                      )}
                    </>
                  )}
                </div>


              </div>

              {/* AUTOMATIC TRANSLATION (custom text only) */}
              {customMode && (
                <div aria-label="Automatic translation" style={{ marginTop: '20px', background: '#121214', border: '1px solid #2d2d34', borderRadius: '8px', padding: '18px 20px', color: '#e4e4e7' }}>
                  <div style={{ marginBottom: '16px' }}>
                    <div style={{ fontSize: '10px', fontWeight: 800, color: '#a1a1aa', letterSpacing: '0.06em', marginBottom: '6px' }}>RECORDING (OPTIONAL) — TRANSCRIBE BY EAR INTO STEP 1</div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap', marginBottom: localAudio ? '8px' : 0 }}>
                      <label htmlFor="local-audio" style={{ padding: '5px 10px', borderRadius: '4px', border: '1px solid #3f3f46', color: '#d4d4d8', fontSize: '11px', fontWeight: 700, cursor: 'pointer' }}>
                        {localAudio ? 'Choose another recording' : 'Choose a recording…'}
                      </label>
                      <input
                        id="local-audio"
                        type="file"
                        accept="audio/*,.mp3,.wav,.ogg,.m4a"
                        style={{ display: 'none' }}
                        onChange={e => {
                          const f = e.target.files?.[0]
                          if (f) setLocalAudio({ url: URL.createObjectURL(f), name: f.name })
                          e.target.value = ''
                        }}
                      />
                      <span style={{ fontSize: '10.5px', color: '#a1a1aa' }}>
                        {localAudio ? localAudio.name + ' · ' : ''}The file is played on this computer only; it is not uploaded or stored. No speech recogniser for Agusan Manobo is available, so type what you hear.
                      </span>
                    </div>
                    {localAudio && <TranscriptionPlayer src={localAudio.url} label={`RECORDING · ${localAudio.name}`} />}
                  </div>
                  <div style={{ fontSize: '10px', fontWeight: 800, color: '#a1a1aa', letterSpacing: '0.06em', marginBottom: '10px' }}>AUTOMATIC TRANSLATION OF THE MANOBO TEXT</div>
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(300px, 1fr))', gap: '16px' }}>
                    <div>
                      <TranslationSuggestion title="ENGLISH" state={autoEn} emptyHint="Type Manobo text in Step 1." />
                      {autoEn.result && !autoEnUsable && !translationEdited && (
                        <div role="status" style={{ fontSize: '11px', color: '#fcd34d', marginTop: '8px' }}>
                          No word was found in the lexicon, so no English is used. Type an English translation below, or classify on the Manobo text alone.
                        </div>
                      )}
                      <label htmlFor="custom-english" style={{ display: 'block', fontSize: '10.5px', fontWeight: 800, color: '#a1a1aa', letterSpacing: '0.05em', margin: '10px 0 4px' }}>
                        ENGLISH USED FOR CLASSIFICATION {translationEdited ? '(EDITED BY YOU)' : '(AUTOMATIC — EDIT TO CORRECT IT)'}
                      </label>
                      <textarea
                        id="custom-english"
                        value={selectedTranslation}
                        onChange={e => {
                          setSelectedTranslation(e.target.value)
                          setTranslationEdited(true)
                          setHasExecuted(false)
                        }}
                        rows={4}
                        placeholder="The automatic English translation appears here; you can correct it."
                        style={{ width: '100%', background: '#09090b', border: '1px solid #27272a', color: '#e4e4e7', fontSize: '12px', lineHeight: 1.5, padding: '8px 10px', borderRadius: '4px', resize: 'vertical', outline: 'none' }}
                      />
                      {translationEdited && (
                        <button
                          type="button"
                          onClick={() => { setTranslationEdited(false); setHasExecuted(false) }}
                          style={{ marginTop: '6px', background: 'transparent', border: '1px solid #3f3f46', color: '#d4d4d8', borderRadius: '4px', fontSize: '10.5px', fontWeight: 700, padding: '3px 8px', cursor: 'pointer' }}
                        >
                          Use the automatic translation again
                        </button>
                      )}
                      {hasExecuted && usedTranslation && usedTranslation.source !== 'ARCHIVE' && (
                        <div data-testid="used-translation" style={{ fontSize: '11px', color: '#a1a1aa', marginTop: '6px' }}>
                          The last classification used {usedTranslation.source === 'EDITED'
                            ? 'your edited English translation'
                            : `the automatic English translation${usedTranslation.coverage !== null ? ` (${Math.round(usedTranslation.coverage * 100)}% of words found in the lexicon)` : ''}`}.
                        </div>
                      )}
                    </div>
                    <div>
                      <TranslationSuggestion title="BISAYA (CEBUANO)" state={autoCeb} emptyHint="Type Manobo text in Step 1." />
                      <div style={{ fontSize: '10.5px', color: '#a1a1aa', marginTop: '6px', lineHeight: 1.5 }}>
                        Shown for reference. The classifier reads the Manobo text and the English translation only.
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {/* FULL-WIDTH CLASSIFICATION REPORT (tabs) */}
              {hasExecuted && !isAnalyzing && serverResult && reportSubject && (
                <ClassificationReport
                  result={serverResult}
                  subject={reportSubject}
                  lexicon={reportLex}
                  genreLabel={code => (code === 'UNCLASSIFIED' ? 'Unclassified' : genreTitle(code))}
                  themeLabel={formatName}
                />
              )}

              {/* RESPONDENT-FRIENDLY EXPLANATION & COLLAPSIBLE TECHNICAL PANEL */}
              {hasExecuted && classificationResult.algorithmicBreakdown && (
                <div
                  style={{
                    marginTop: '28px',
                    background: '#121214',
                    border: '1px solid #2d2d34',
                    borderRadius: '8px',
                    padding: '24px',
                  }}
                >
                  {/* Section Header: Friendly for Respondents */}
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '18px', borderBottom: '1px solid #27272a', paddingBottom: '12px', flexWrap: 'wrap', gap: '8px' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                      <span style={{ fontSize: '22px' }}>💡</span>
                      <div>
                        <h4 style={{ margin: 0, fontSize: '15px', fontWeight: 700, color: '#ffffff' }}>
                          {t('diag_explain_title')}
                        </h4>
                        <span style={{ fontSize: '11px', color: '#a1a1aa' }}>
                          {t('diag_explain_sub')}
                        </span>
                      </div>
                    </div>
                    <div style={{ fontSize: '10px', color: '#10b981', background: 'rgba(16, 185, 129, 0.1)', border: '1px solid rgba(16, 185, 129, 0.3)', padding: '3px 8px', borderRadius: '4px', fontWeight: 700 }}>
                      Rule-Based + Machine Learning
                    </div>
                  </div>

                  {/* 3 Respondent-Friendly Cards */}
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))', gap: '14px', marginBottom: '20px' }}>
                    {/* Card 1: Katutubong Patunay (Detected Words) */}
                    <div style={{ background: '#18181b', border: '1px solid #27272a', borderRadius: '6px', padding: '16px' }}>
                      <div style={{ fontSize: '11px', fontWeight: 800, color: '#f1b80d', letterSpacing: '0.04em', marginBottom: '8px', display: 'flex', alignItems: 'center', gap: '6px' }}>
                        <span>🌿</span>
                        <span>{t('rat_card1_title')}</span>
                      </div>
                      <p style={{ fontSize: '11px', color: '#a1a1aa', lineHeight: 1.5, margin: '0 0 10px 0' }}>
                        {t('rat_card1_desc')}
                      </p>
                      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px' }}>
                        {(serverResult?.explanation?.evidence
                          ? Array.from(new Set<string>([...serverResult.explanation.evidence.ruleTerms, ...serverResult.explanation.evidence.learnedWords])).slice(0, 6).map(term => ({ term }))
                          : classificationResult.algorithmicBreakdown.topFeatures.slice(0, 5)
                        ).map((f, i) => (
                          <span
                            key={i}
                            style={{
                              fontSize: '11px',
                              background: '#27272a',
                              border: '1px solid #3f3f46',
                              padding: '3px 8px',
                              borderRadius: '4px',
                              color: '#fef08a',
                              fontWeight: 600,
                            }}
                          >
                            &ldquo;{f.term}&rdquo;
                          </span>
                        ))}
                        {(serverResult?.explanation?.evidence
                          ? serverResult.explanation.evidence.ruleTerms.length + serverResult.explanation.evidence.learnedWords.length === 0
                          : classificationResult.algorithmicBreakdown.topFeatures.length === 0) && (
                            <span style={{ fontSize: '11px', color: '#a1a1aa', fontStyle: 'italic' }}>No rule term or learned word stood out in this text.</span>
                          )}
                      </div>
                    </div>

                    {/* Card 2: Taxonomy description of the predicted genre (Eugenio 1996 / Andres 1985) */}
                    <div style={{ background: '#18181b', border: '1px solid #27272a', borderRadius: '6px', padding: '16px' }}>
                      <div style={{ fontSize: '11px', fontWeight: 800, color: '#38bdf8', letterSpacing: '0.04em', marginBottom: '8px', display: 'flex', alignItems: 'center', gap: '6px' }}>
                        <span>📜</span>
                        <span>{t('rat_card2_title')}</span>
                      </div>
                      <p style={{ fontSize: '11px', color: '#a1a1aa', lineHeight: 1.5, margin: '0 0 8px 0' }}>
                        {serverResult?.scoreCard?.abstained
                          ? <>No genre was assigned: no score reached the minimum, so the entry goes to a human reviewer. Highest score: <strong>{serverResult.scoreCard.top ? genreTitle(serverResult.scoreCard.top.genre) : '—'}</strong>.</>
                          : <>{t('rat_card2_prefix')} <strong>{serverResult?.explanation?.evidence?.genreLabel || genreTitle(classificationResult.genre.value)}</strong> {t('rat_card2_suffix')}</>}
                      </p>
                      {/* Genre definition from the database (Eugenio 1996), not text written in code */}
                      {serverResult?.explanation?.evidence?.definition && (
                        <div style={{ fontSize: '10.5px', color: '#94a3b8', lineHeight: 1.4 }}>
                          {serverResult.explanation.evidence.definition}
                        </div>
                      )}
                    </div>

                    {/* Card 3: Toleransya sa Katutubong Baybay (Dialect & Spelling Variations) */}
                    <div style={{ background: '#18181b', border: '1px solid #27272a', borderRadius: '6px', padding: '16px' }}>
                      <div style={{ fontSize: '11px', fontWeight: 800, color: '#10b981', letterSpacing: '0.04em', marginBottom: '8px', display: 'flex', alignItems: 'center', gap: '6px' }}>
                        <span>🗣️</span>
                        <span>{t('rat_card3_title')}</span>
                      </div>
                      <p style={{ fontSize: '11px', color: '#a1a1aa', lineHeight: 1.5, margin: '0 0 8px 0' }}>
                        {t('rat_card3_desc')}
                      </p>
                      {classificationResult.algorithmicBreakdown.fuzzyMatches.length > 0 ? (
                        <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
                          {classificationResult.algorithmicBreakdown.fuzzyMatches.slice(0, 2).map((fuz, idx) => (
                            <div key={idx} style={{ fontSize: '10.5px', color: '#d4d4d8' }}>
                              ✓ {t('rat_card3_match_a')} &ldquo;<strong>{fuz.token}</strong>&rdquo; {t('rat_card3_match_b')} <strong>{fuz.matchedCanonical}</strong> ({fuz.gloss}).
                            </div>
                          ))}
                        </div>
                      ) : (
                        <div style={{ fontSize: '10.5px', color: '#a1a1aa', fontStyle: 'italic' }}>
                          ✓ {t('rat_card3_none')}
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Toggle Button & Panel for Panel Defense Technical Rigor (Only rendered when defense mode is enabled) */}
                  {isDefenseMode && (
                    <>
                      <div style={{ borderTop: '1px dashed #27272a', paddingTop: '16px', display: 'flex', justifyContent: 'center' }}>
                        <button
                          type="button"
                          onClick={() => setShowTechnicalDetails(!showTechnicalDetails)}
                          className="btn-anim"
                          style={{
                            padding: '9px 18px',
                            background: showTechnicalDetails ? '#27272a' : '#1e1e24',
                            border: '1px solid #3f3f46',
                            borderRadius: '6px',
                            color: showTechnicalDetails ? '#f1b80d' : '#a1a1aa',
                            fontSize: '11px',
                            fontWeight: 700,
                            cursor: 'pointer',
                            display: 'flex',
                            alignItems: 'center',
                            gap: '8px',
                            transition: 'all 0.2s ease',
                          }}
                        >
                          <span>{showTechnicalDetails ? '▲' : '🔬'}</span>
                          <span>
                            {showTechnicalDetails
                              ? 'Itago ang Teknikal na Detalye'
                              : 'Ipakita ang Detalyadong Machine Learning at Matematika (Para sa Panel Defense)'}
                          </span>
                        </button>
                      </div>

                      {/* COLLAPSIBLE TECHNICAL PANEL FOR CAPSTONE DEFENSE */}
                      {showTechnicalDetails && (
                        <div style={{ marginTop: '20px', paddingTop: '16px', borderTop: '1px solid #27272a' }}>
                          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '14px', flexWrap: 'wrap', gap: '8px' }}>
                            <div>
                              <div style={{ fontSize: '10.5px', fontWeight: 800, color: '#f1b80d', letterSpacing: '0.08em', textTransform: 'uppercase' }}>
                                Technical Proof for Panel Defense
                              </div>
                              <h5 style={{ margin: 0, fontSize: '14px', fontWeight: 700, color: '#ffffff' }}>
                                Multi-Tier Machine Learning & Mathematical Derivations
                              </h5>
                            </div>
                            <span style={{ fontSize: '10px', color: '#10b981', background: 'rgba(16, 185, 129, 0.1)', border: '1px solid rgba(16, 185, 129, 0.3)', padding: '3px 8px', borderRadius: '4px', fontWeight: 700 }}>
                              Explainable AI (XAI)
                            </span>
                          </div>

                          {/* Live Formula Display */}
                          <div style={{ background: '#09090b', border: '1px solid #27272a', borderRadius: '6px', padding: '12px 16px', marginBottom: '18px' }}>
                            <div style={{ fontSize: '10.5px', fontWeight: 800, color: '#f1b80d', letterSpacing: '0.06em', marginBottom: '4px' }}>
                              MATHEMATICAL DERIVATION:
                            </div>
                            <div style={{ fontFamily: 'monospace', fontSize: '11.5px', color: '#e2e8f0', lineHeight: 1.5 }}>
                              {classificationResult.algorithmicBreakdown.mathematicalExplanation}
                            </div>
                          </div>

                          {/* Multi-Tier Component Contribution Cards */}
                          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: '12px', marginBottom: '18px' }}>
                            {/* 1. Supervised Machine Learning (Naive Bayes) */}
                            <div style={{ background: '#18181b', border: '1px solid #3b204e', borderRadius: '6px', padding: '12px' }}>
                              <div style={{ fontSize: '10.5px', fontWeight: 800, color: '#c084fc', letterSpacing: '0.05em', marginBottom: '4px', display: 'flex', alignItems: 'center', gap: '4px' }}>
                                <span>🤖</span>
                                <span>1. SUPERVISED ML</span>
                              </div>
                              <div style={{ fontSize: '20px', fontWeight: 800, color: '#ffffff' }}>
                                {(classificationResult.algorithmicBreakdown.scoreBreakdown.naiveBayesProbability * 100).toFixed(1)}%
                              </div>
                              <div style={{ fontSize: '10.5px', color: '#a1a1aa', marginTop: '3px' }}>
                                Multinomial Naive Bayes posterior probability (Laplace α=1.0)
                              </div>
                            </div>

                            {/* 2. Character N-Gram VSM */}
                            <div style={{ background: '#18181b', border: '1px solid #4a1935', borderRadius: '6px', padding: '12px' }}>
                              <div style={{ fontSize: '10.5px', fontWeight: 800, color: '#f472b6', letterSpacing: '0.05em', marginBottom: '4px', display: 'flex', alignItems: 'center', gap: '4px' }}>
                                <span>🔤</span>
                                <span>2. CHAR N-GRAM</span>
                              </div>
                              <div style={{ fontSize: '20px', fontWeight: 800, color: '#ffffff' }}>
                                {(classificationResult.algorithmicBreakdown.scoreBreakdown.charNgramSimilarity * 100).toFixed(1)}%
                              </div>
                              <div style={{ fontSize: '10.5px', color: '#a1a1aa', marginTop: '3px' }}>
                                Word-bounded 3-5-gram TF-IDF cosine alignment
                              </div>
                            </div>

                            {/* 3. Statistical IR (VSM TF-IDF) */}
                            <div style={{ background: '#18181b', border: '1px solid #1e3a5f', borderRadius: '6px', padding: '12px' }}>
                              <div style={{ fontSize: '10.5px', fontWeight: 800, color: '#38bdf8', letterSpacing: '0.05em', marginBottom: '4px', display: 'flex', alignItems: 'center', gap: '4px' }}>
                                <span>📐</span>
                                <span>3. STATISTICAL IR</span>
                              </div>
                              <div style={{ fontSize: '20px', fontWeight: 800, color: '#ffffff' }}>
                                {(classificationResult.algorithmicBreakdown.scoreBreakdown.vsmCosineSimilarity * 100).toFixed(1)}%
                              </div>
                              <div style={{ fontSize: '10.5px', color: '#a1a1aa', marginTop: '3px' }}>
                                TF-IDF Cosine Similarity angle cos(θ)
                              </div>
                            </div>

                            {/* 4. Domain Ontology & Dialect Rules */}
                            <div style={{ background: '#18181b', border: '1px solid #422006', borderRadius: '6px', padding: '12px' }}>
                              <div style={{ fontSize: '10.5px', fontWeight: 800, color: '#f59e0b', letterSpacing: '0.05em', marginBottom: '4px', display: 'flex', alignItems: 'center', gap: '4px' }}>
                                <span>📜</span>
                                <span>4. DOMAIN & DIALECT</span>
                              </div>
                              <div style={{ fontSize: '20px', fontWeight: 800, color: '#ffffff' }}>
                                {(classificationResult.algorithmicBreakdown.scoreBreakdown.ruleConfidence * 100).toFixed(1)}%
                              </div>
                              <div style={{ fontSize: '10.5px', color: '#a1a1aa', marginTop: '3px' }}>
                                Eugenio (1996) rules + Levenshtein fuzzy match
                              </div>
                            </div>
                          </div>

                          {/* Two-Column Details: ML / NLP Feature Derivations & Character N-Gram VSM */}
                          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))', gap: '16px' }}>
                            {/* Column 1: Naive Bayes Most Predictive Words & TF-IDF Features */}
                            <div style={{ background: '#18181b', border: '1px solid #27272a', borderRadius: '6px', padding: '14px' }}>
                              <div style={{ fontSize: '10px', fontWeight: 800, color: '#c084fc', letterSpacing: '0.05em', marginBottom: '10px', display: 'flex', justifyContent: 'space-between' }}>
                                <span>ML PREDICTIVE WORDS (LOG-ODDS)</span>
                                <span style={{ color: '#a1a1aa' }}>NAIVE BAYES INFERENCE</span>
                              </div>
                              {classificationResult.algorithmicBreakdown.naiveBayes.topPredictiveFeatures.length > 0 ? (
                                <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                                  {classificationResult.algorithmicBreakdown.naiveBayes.topPredictiveFeatures.map((feat, idx) => (
                                    <div key={idx} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: '11px', background: '#121214', padding: '5px 8px', borderRadius: '4px' }}>
                                      <span style={{ fontFamily: 'monospace', color: '#c084fc', fontWeight: 700 }}>&ldquo;{feat.word}&rdquo;</span>
                                      <span style={{ fontSize: '10.5px', color: '#a1a1aa' }}>
                                        Likelihood: {feat.classLikelihood} | <strong style={{ color: '#10b981' }}>+{feat.logOddsRatio} log-odds</strong>
                                      </span>
                                    </div>
                                  ))}
                                </div>
                              ) : (
                                <div style={{ fontSize: '11px', color: '#a1a1aa', fontStyle: 'italic' }}>Vocabulary words match training priors.</div>
                              )}

                              <div style={{ marginTop: '14px', paddingTop: '10px', borderTop: '1px solid #27272a' }}>
                                <div style={{ fontSize: '10.5px', fontWeight: 800, color: '#f1b80d', marginBottom: '6px' }}>
                                  TOP TF-IDF TERM WEIGHTS:
                                </div>
                                <div style={{ display: 'flex', flexWrap: 'wrap', gap: '4px' }}>
                                  {classificationResult.algorithmicBreakdown.topFeatures.slice(0, 4).map((f, i) => (
                                    <span key={i} style={{ fontSize: '10.5px', background: '#09090b', border: '1px solid #27272a', padding: '2px 6px', borderRadius: '3px', color: '#e2e8f0' }}>
                                      {f.term} (w={f.tfidf.toFixed(1)})
                                    </span>
                                  ))}
                                </div>
                              </div>
                            </div>

                            {/* Column 2: Character N-Gram Alignment & Dialect Matches */}
                            <div style={{ background: '#18181b', border: '1px solid #27272a', borderRadius: '6px', padding: '14px' }}>
                              <div style={{ fontSize: '10px', fontWeight: 800, color: '#f472b6', letterSpacing: '0.05em', marginBottom: '10px', display: 'flex', justifyContent: 'space-between' }}>
                                <span>CHARACTER N-GRAM SUB-WORD MATCHES</span>
                                <span style={{ color: '#a1a1aa' }}>SUB-WORD VSM</span>
                              </div>
                              <div style={{ fontSize: '10px', color: '#a1a1aa', marginBottom: '8px' }}>
                                Sub-word Predicted Class: <strong style={{ color: '#ffffff' }}>{classificationResult.algorithmicBreakdown.charNgram.predictedGenre}</strong>
                              </div>
                              {/* Sub-word Scores */}
                              <div style={{ background: '#09090b', padding: '8px', borderRadius: '4px', fontFamily: 'monospace', fontSize: '10.5px', color: '#38bdf8', marginBottom: '12px', wordBreak: 'break-all' }}>
                                Top N-Gram Scores: {classificationResult.algorithmicBreakdown.charNgram.allGenreScores.slice(0, 4).map(s => `${s.genre}: ${(s.similarity * 100).toFixed(1)}%`).join(' | ')}
                              </div>

                              <div style={{ paddingTop: '8px', borderTop: '1px solid #27272a' }}>
                                <div style={{ fontSize: '10.5px', fontWeight: 800, color: '#10b981', marginBottom: '6px' }}>
                                  DIALECTAL ORTHOGRAPHIC TOLERANCE (LEVENSHTEIN + DICE):
                                </div>
                                {classificationResult.algorithmicBreakdown.fuzzyMatches.length > 0 ? (
                                  <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
                                    {classificationResult.algorithmicBreakdown.fuzzyMatches.slice(0, 3).map((fuz, idx) => (
                                      <div key={idx} style={{ fontSize: '10px', color: '#d4d4d8' }}>
                                        • &ldquo;{fuz.token}&rdquo; → canonical <strong>{fuz.matchedCanonical}</strong> ({Math.round(fuz.similarity * 100)}% match, {fuz.gloss})
                                      </div>
                                    ))}
                                  </div>
                                ) : (
                                  <div style={{ fontSize: '10px', color: '#a1a1aa', fontStyle: 'italic' }}>
                                    Standard orthography detected; no non-standard phoneme variants.
                                  </div>
                                )}
                              </div>
                            </div>
                          </div>

                        </div>
                      )}
                    </>
                  )}

                </div>
              )}
            </section>

            {/* SECTION 4: ENTRY TRANSLATIONS */}
            {hasExecuted && selectedEntryId !== 'custom' && (selectedTranslation || selectedBisayaTranslation) && (
              <section style={{ marginBottom: '40px' }}>
                <div style={{ display: 'flex', alignItems: 'center', margin: '0 0 24px 0' }}>
                  <div style={{ flex: 1, height: '1px', background: 'var(--border-color)' }} />
                  <h2
                    style={{
                      margin: '0 24px',
                      fontSize: '26px',
                      fontWeight: 700,
                      fontFamily: 'Cormorant Garamond, Georgia, serif',
                      color: 'var(--text-primary)',
                      textAlign: 'center'
                    }}
                  >
                    Entry Translations
                  </h2>
                  <div style={{ flex: 1, height: '1px', background: 'var(--border-color)' }} />
                </div>

                <p style={{ fontSize: '13px', color: 'var(--text-secondary)', lineHeight: 1.6, margin: '0 auto 24px auto', textAlign: 'center' }}>
                  English and Bisaya (Cebuano) translations for the selected archive entry are provided here as a scholarly reference for the classification framework.
                </p>

                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))', gap: '24px', maxWidth: '1000px', margin: '0 auto' }}>
                  <div
                    className="stagger-item card-hover"
                    style={{
                      background: 'var(--bg-surface)',
                      border: '1px solid var(--border-color)',
                      borderRadius: '0px',
                      padding: '20px',
                    }}
                  >
                    <h3
                      style={{
                        margin: '0 0 12px',
                        fontSize: '10px',
                        fontWeight: 800,
                        color: 'var(--brand-accent)',
                        letterSpacing: '0.05em',
                        borderBottom: '1px solid var(--border-color)',
                        paddingBottom: '8px'
                      }}
                    >
                      TRANSLATION (ENGLISH)
                    </h3>
                    <p
                      style={{
                        margin: 0,
                        fontSize: '13px',
                        lineHeight: 1.6,
                        color: 'var(--text-secondary)',
                        whiteSpace: 'pre-line',
                        fontFamily: 'Inter, sans-serif'
                      }}
                    >
                      {selectedTranslation || 'No translation available.'}
                    </p>
                  </div>

                  <div
                    className="stagger-item card-hover"
                    style={{
                      background: 'var(--bg-surface)',
                      border: '1px solid var(--border-color)',
                      borderRadius: '0px',
                      padding: '20px',
                    }}
                  >
                    <h3
                      style={{
                        margin: '0 0 12px',
                        fontSize: '10px',
                        fontWeight: 800,
                        color: 'var(--brand-accent)',
                        letterSpacing: '0.05em',
                        borderBottom: '1px solid var(--border-color)',
                        paddingBottom: '8px'
                      }}
                    >
                      TRANSLATION (BISAYA/CEBUANO)
                    </h3>
                    <p
                      style={{
                        margin: 0,
                        fontSize: '13px',
                        lineHeight: 1.6,
                        color: 'var(--text-secondary)',
                        whiteSpace: 'pre-line',
                        fontFamily: 'Inter, sans-serif'
                      }}
                    >
                      {selectedBisayaTranslation || 'No translation available.'}
                    </p>
                  </div>
                </div>
              </section>
            )}

          </main>

        </div>
      </div>

      {/* CHAPTER 4 COMPARATIVE ALGORITHM BENCHMARK MODAL */}
      {showBenchmarkModal && (
        <div
          style={{
            position: 'fixed',
            top: 0,
            left: 0,
            width: '100vw',
            height: '100vh',
            background: 'rgba(0, 0, 0, 0.85)',
            backdropFilter: 'blur(4px)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            zIndex: 9999,
            padding: '20px',
          }}
          onClick={() => setShowBenchmarkModal(false)}
        >
          <div
            className="p-4 sm:p-8"
            style={{
              background: '#18181b',
              border: '1px solid #3f3f46',
              borderRadius: '8px',
              width: '100%',
              maxWidth: '840px',
              maxHeight: '90vh',
              overflowY: 'auto',
              color: '#e2e8f0',
              boxShadow: '0 25px 50px -12px rgba(0, 0, 0, 0.7)',
            }}
            onClick={(e) => e.stopPropagation()}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: '20px' }}>
              <div>
                <div style={{ fontSize: '10px', fontWeight: 800, color: '#f1b80d', letterSpacing: '0.08em', textTransform: 'uppercase', marginBottom: '4px' }}>
                  Chapter 4: Results & Discussion
                </div>
                <h3 style={{ margin: 0, fontSize: '26px', fontWeight: 700, color: '#ffffff', fontFamily: 'Cormorant Garamond, serif' }}>
                  Comparative Evaluation Matrix (Panel Defense)
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setShowBenchmarkModal(false)}
                style={{
                  background: '#27272a',
                  border: 'none',
                  color: '#a1a1aa',
                  fontSize: '18px',
                  width: '32px',
                  height: '32px',
                  borderRadius: '50%',
                  cursor: 'pointer',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                ✕
              </button>
            </div>

            <p style={{ fontSize: '12px', color: '#a1a1aa', lineHeight: 1.6, marginBottom: '20px' }}>
              Empirical comparative benchmark gamit ang Leave-One-Out Cross-Validation (LOOCV) laban sa baseline models sa lahat ng {comparativeReport.hybridEnsemble.sampleSize} na mga akdang pampanitikan ng Agusan Manobo.
            </p>
            <div data-testid="benchmark-caveat" style={{ fontSize: '12px', color: '#fde68a', background: 'rgba(245, 158, 11, 0.08)', border: '1px solid rgba(245, 158, 11, 0.35)', borderRadius: '6px', padding: '10px 12px', lineHeight: 1.55, marginBottom: '20px' }}>
              <b>Read with care.</b> This is leave-one-out on the same {comparativeReport.hybridEnsemble.sampleSize} archive entries the rule terms were partly written from, using the in-app learned models (not the trained Logistic Regression model). It is not an independent test and overstates how well the system generalises. For the leakage-controlled results (nested cross-validation, rule terms from the held-out entry removed) see Admin › Evaluation History.
            </div>

            {/* Benchmark Table */}
            <div style={{ overflowX: 'auto', marginBottom: '24px' }}>
              <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '12px', textAlign: 'left' }}>
                <thead>
                  <tr style={{ background: '#121214', borderBottom: '2px solid #27272a' }}>
                    <th style={{ padding: '12px', color: '#a1a1aa', fontWeight: 800, fontSize: '10px' }}>MODEL NG PAG-UURI</th>
                    <th style={{ padding: '12px', color: '#a1a1aa', fontWeight: 800, fontSize: '10px' }}>ACCURACY</th>
                    <th style={{ padding: '12px', color: '#a1a1aa', fontWeight: 800, fontSize: '10px' }}>PRECISION (MACRO)</th>
                    <th style={{ padding: '12px', color: '#a1a1aa', fontWeight: 800, fontSize: '10px' }}>RECALL (MACRO)</th>
                    <th style={{ padding: '12px', color: '#a1a1aa', fontWeight: 800, fontSize: '10px' }}>F1-SCORE</th>
                    <th style={{ padding: '12px', color: '#a1a1aa', fontWeight: 800, fontSize: '10px' }}>VERDICT</th>
                  </tr>
                </thead>
                <tbody>
                  {/* Model 1 */}
                  <tr style={{ borderBottom: '1px solid #27272a', background: '#18181b' }}>
                    <td style={{ padding: '12px', fontWeight: 700, color: '#f59e0b' }}>
                      1. Rule-Based (rules only)
                      <div style={{ fontSize: '10.5px', color: '#a1a1aa', fontWeight: 400 }}>Static keyword heuristic lookups</div>
                    </td>
                    <td style={{ padding: '12px' }}>{(comparativeReport.ruleBased.accuracy * 100).toFixed(1)}%</td>
                    <td style={{ padding: '12px' }}>{comparativeReport.ruleBased.precision.toFixed(3)}</td>
                    <td style={{ padding: '12px' }}>{comparativeReport.ruleBased.recall.toFixed(3)}</td>
                    <td style={{ padding: '12px', fontWeight: 700 }}>{comparativeReport.ruleBased.f1.toFixed(3)}</td>
                    <td style={{ padding: '12px', color: '#a1a1aa' }}>Baseline</td>
                  </tr>

                  {/* Model 2 */}
                  <tr style={{ borderBottom: '1px solid #27272a', background: '#18181b' }}>
                    <td style={{ padding: '12px', fontWeight: 700, color: '#38bdf8' }}>
                      2. TF-IDF VSM
                      <div style={{ fontSize: '10.5px', color: '#a1a1aa', fontWeight: 400 }}>Statistical Vector Space Cosine Similarity</div>
                    </td>
                    <td style={{ padding: '12px' }}>{(comparativeReport.tfidfVsm.accuracy * 100).toFixed(1)}%</td>
                    <td style={{ padding: '12px' }}>{comparativeReport.tfidfVsm.precision.toFixed(3)}</td>
                    <td style={{ padding: '12px' }}>{comparativeReport.tfidfVsm.recall.toFixed(3)}</td>
                    <td style={{ padding: '12px', fontWeight: 700 }}>{comparativeReport.tfidfVsm.f1.toFixed(3)}</td>
                    <td style={{ padding: '12px', color: '#38bdf8' }}>Statistical IR</td>
                  </tr>

                  {/* Model 3 */}
                  <tr style={{ borderBottom: '1px solid #27272a', background: '#18181b' }}>
                    <td style={{ padding: '12px', fontWeight: 700, color: '#c084fc' }}>
                      3. Multinomial Naive Bayes
                      <div style={{ fontSize: '10.5px', color: '#c084fc', fontWeight: 400 }}>Supervised Machine Learning (Laplace α=1.0)</div>
                    </td>
                    <td style={{ padding: '12px' }}>{(comparativeReport.naiveBayes.accuracy * 100).toFixed(1)}%</td>
                    <td style={{ padding: '12px' }}>{comparativeReport.naiveBayes.precision.toFixed(3)}</td>
                    <td style={{ padding: '12px' }}>{comparativeReport.naiveBayes.recall.toFixed(3)}</td>
                    <td style={{ padding: '12px', fontWeight: 700 }}>{comparativeReport.naiveBayes.f1.toFixed(3)}</td>
                    <td style={{ padding: '12px' }}>
                      <span style={{ background: '#a855f7', color: '#fff', padding: '1px 5px', borderRadius: '3px', fontSize: '10.5px', fontWeight: 800 }}>100% ML</span>
                    </td>
                  </tr>

                  {/* Model 4 */}
                  <tr style={{ borderBottom: '1px solid #27272a', background: '#18181b' }}>
                    <td style={{ padding: '12px', fontWeight: 700, color: '#f472b6' }}>
                      4. Character N-Gram VSM
                      <div style={{ fontSize: '10.5px', color: '#a1a1aa', fontWeight: 400 }}>Word-bounded 3-5-gram sub-word model</div>
                    </td>
                    <td style={{ padding: '12px' }}>{(comparativeReport.charNgram.accuracy * 100).toFixed(1)}%</td>
                    <td style={{ padding: '12px' }}>{comparativeReport.charNgram.precision.toFixed(3)}</td>
                    <td style={{ padding: '12px' }}>{comparativeReport.charNgram.recall.toFixed(3)}</td>
                    <td style={{ padding: '12px', fontWeight: 700 }}>{comparativeReport.charNgram.f1.toFixed(3)}</td>
                    <td style={{ padding: '12px', color: '#f472b6' }}>Sub-word VSM</td>
                  </tr>

                  {/* Model 5 */}
                  <tr style={{ background: 'rgba(16, 185, 129, 0.08)', borderBottom: '2px solid #10b981' }}>
                    <td style={{ padding: '12px', fontWeight: 700, color: '#10b981' }}>
                      5. Hybrid Ensemble (Proposed)
                      <div style={{ fontSize: '10.5px', color: '#10b981', fontWeight: 400 }}>NB + TF-IDF + Char N-gram + k-NN (learned models only; rules = baseline)</div>
                    </td>
                    <td style={{ padding: '12px', fontWeight: 800, color: '#10b981' }}>{(comparativeReport.hybridEnsemble.accuracy * 100).toFixed(1)}%</td>
                    <td style={{ padding: '12px', fontWeight: 700 }}>{comparativeReport.hybridEnsemble.precision.toFixed(3)}</td>
                    <td style={{ padding: '12px', fontWeight: 700 }}>{comparativeReport.hybridEnsemble.recall.toFixed(3)}</td>
                    <td style={{ padding: '12px', fontWeight: 800, color: '#10b981' }}>{comparativeReport.hybridEnsemble.f1.toFixed(3)}</td>
                    <td style={{ padding: '12px' }}>
                      <span style={{ background: '#10b981', color: '#000', padding: '2px 6px', borderRadius: '3px', fontSize: '10px', fontWeight: 800 }}>
                        {comparativeReport.winner.includes('HYBRID_ENSEMBLE') ? 'TOP F1' : 'PROPOSED'}
                      </span>
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>

            {holdoutReport && holdoutReport.systems.length > 0 && (
              <div data-testid="holdout-benchmark-section" style={{ marginBottom: '24px' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '10px', flexWrap: 'wrap', gap: '8px' }}>
                  <div>
                    <div style={{ fontSize: '10px', fontWeight: 800, color: '#10b981', letterSpacing: '0.08em', textTransform: 'uppercase', marginBottom: '2px' }}>
                      Out-of-Sample Generalization Check (Run {holdoutReport.runId} · {holdoutReport.date.slice(0, 10)})
                    </div>
                    <h4 style={{ margin: 0, fontSize: '18px', fontWeight: 700, color: '#ffffff', fontFamily: 'Cormorant Garamond, serif' }}>
                      Independent Hold-Out Test Set ({holdoutReport.testSize} Unseen Pieces Outside the {holdoutReport.trainSize} Training Entries)
                    </h4>
                  </div>
                </div>
                <p style={{ fontSize: '11.5px', color: '#a1a1aa', lineHeight: 1.55, margin: '0 0 12px 0' }}>
                  Evaluated on {holdoutReport.testSize} previously unseen Manobo oral literature entries excluded from rule crafting, model training, and threshold tuning. Low-confidence predictions (&lt; 35%) intentionally abstain to Human Review instead of guessing blindly.
                </p>
                <div style={{ overflowX: 'auto' }}>
                  <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '12px', textAlign: 'left' }}>
                    <thead>
                      <tr style={{ background: '#121214', borderBottom: '2px solid #27272a' }}>
                        <th style={{ padding: '10px', color: '#a1a1aa', fontWeight: 800, fontSize: '10px' }}>SYSTEM</th>
                        <th style={{ padding: '10px', color: '#a1a1aa', fontWeight: 800, fontSize: '10px' }}>OVERALL ACC</th>
                        <th style={{ padding: '10px', color: '#a1a1aa', fontWeight: 800, fontSize: '10px' }}>MACRO F1</th>
                        <th style={{ padding: '10px', color: '#a1a1aa', fontWeight: 800, fontSize: '10px' }}>COVERAGE</th>
                        <th style={{ padding: '10px', color: '#a1a1aa', fontWeight: 800, fontSize: '10px' }}>ACC ON ANSWERED</th>
                      </tr>
                    </thead>
                    <tbody>
                      {holdoutReport.systems.map(row => {
                        const isHybrid = row.system === 'HYBRID_DEPLOYED'
                        const label =
                          row.system === 'MAJORITY'
                            ? 'Majority Class Baseline'
                            : row.system === 'RULES_FRAMEWORK_ONLY'
                              ? 'Rules Alone (Framework Only)'
                              : row.system === 'ML_ONLY'
                                ? 'ML Ensemble Alone'
                                : 'Hybrid Deployed (Rules + ML, τ=0.35)'
                        return (
                          <tr
                            key={row.system}
                            style={{
                              borderBottom: isHybrid ? '2px solid #10b981' : '1px solid #27272a',
                              background: isHybrid ? 'rgba(16, 185, 129, 0.08)' : '#18181b',
                            }}
                          >
                            <td style={{ padding: '10px', fontWeight: 700, color: isHybrid ? '#10b981' : '#e4e4e7' }}>{label}</td>
                            <td style={{ padding: '10px', fontWeight: isHybrid ? 800 : 500 }}>{(row.accuracy * 100).toFixed(1)}%</td>
                            <td style={{ padding: '10px', fontWeight: 700, color: isHybrid ? '#10b981' : '#e4e4e7' }}>{row.macroF1.toFixed(3)}</td>
                            <td style={{ padding: '10px' }}>{(row.coverage * 100).toFixed(1)}%</td>
                            <td style={{ padding: '10px', fontWeight: 600 }}>{(row.accuracyOnAnswered * 100).toFixed(1)}%</td>
                          </tr>
                        )
                      })}
                    </tbody>
                  </table>
                </div>
              </div>
            )}

            {/* Academic Panel Defense Rebuttal Box */}
            <div style={{ background: '#121214', border: '1px solid #27272a', borderRadius: '6px', padding: '16px', marginBottom: '20px' }}>
              <div style={{ fontSize: '10px', fontWeight: 800, color: '#f1b80d', letterSpacing: '0.06em', marginBottom: '6px' }}>
                ACADEMIC DEFENSE VERBAL SCRIPT:
              </div>
              <p style={{ margin: 0, fontSize: '12px', color: '#d4d4d8', lineHeight: 1.6 }}>
                &ldquo;{comparativeReport.academicDefenseSummary}&rdquo;
              </p>
            </div>

            <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
              <button
                type="button"
                onClick={() => setShowBenchmarkModal(false)}
                style={{
                  padding: '8px 18px',
                  background: '#27272a',
                  border: '1px solid #3f3f46',
                  color: '#ffffff',
                  borderRadius: '6px',
                  fontSize: '12px',
                  fontWeight: 700,
                  cursor: 'pointer',
                }}
              >
                Close Benchmark Matrix
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
