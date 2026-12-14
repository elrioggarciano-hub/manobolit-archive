'use client'

import dynamic from 'next/dynamic'
import CountUp from '@/components/CountUp'
import { useLanguage } from '@/lib/context/LanguageContext'
import { prettyCode, pluralTitle } from '@/lib/genreTaxonomy'

import type { LocationStat } from '@/lib/geo'
export type { LocationStat }

export interface GenreStat {
  genre: string
  count: number
  percent: number
}

export interface ThemeStat {
  theme: string
  count: number
  percent?: number
}

export interface AccuracyMetrics {
  accuracy: number
  precision: number
  recall: number
  f1: number
  sampleSize: number
  trainedSamples?: number
  vocabularySize?: number
  lastRetrainTime?: string
  /** what was evaluated (e.g. rule-based + machine learning) */
  method?: string
  /** share of entries the system answers at its confidence threshold, and accuracy on those */
  coverage?: number
  answeredAccuracy?: number
  rulesOnlyAccuracy?: number
  mlOnlyAccuracy?: number
  /** Stricter saved evaluation (EvaluationRun): production rules with the held-out entry's own keywords removed */
  strict?: StrictEstimate | null
  /** Independent hold-out test set evaluation (HOLDOUT_TEST) outside all training entries */
  holdout?: HoldoutEstimate | null
}

export interface HoldoutEstimate {
  runId: string
  date: string
  n: number
  trainedOn: number
  hybrid?: number
  coverage?: number
  answeredAccuracy?: number
  macroF1?: number
  rulesOnly?: number
  mlOnly?: number
  majority?: number
}

export interface StrictEstimate {
  runId: string
  date: string
  n: number
  hybrid?: number
  rulesOnly?: number
  mlOnly?: number
  coverage?: number
}

export interface ExportRecord {
  id: string
  title: string
  manoboTitle: string
  englishTitle: string
  type: string
  genre: string
  themes: string
  culturalElements: string
  transcription: string
  translation: string
  bisayaTranslation: string
  source: string
  yearCollected: number | string
  narrator: string
  communityLocation: string
  province: string
  municipality: string
  barangay: string
  audioFile: string
}

// Wraps a CSV cell in quotes and escapes embedded quotes, so titles,
// transcriptions, and translations containing commas or line breaks don't
// corrupt the column structure.
function csvCell(value: string | number): string {
  const str = String(value ?? '')
  return `"${str.replace(/"/g, '""')}"`
}

const TYPE_LABELS: Record<string, string> = {
  ORAL_LITERATURE: 'Oral Literature',
  FOLK_SONG: 'Folk Song',
}

// Genre names come from the taxonomy table (passed in as genreTitles); none is listed in the code.
// Charts and counts use the plural ("Riddles: 8"); the records export uses the full singular title.

function formatThemeLabel(theme: string): string {
  return theme
    .split('_')
    .map(word => (word.toUpperCase() === 'AND' ? '&' : word.charAt(0) + word.slice(1).toLowerCase()))
    .join(' ')
}

// Leaflet touches `window` at import time, so it can only run in the browser —
// dynamically import with ssr disabled rather than importing react-leaflet directly.
const RegionalMap = dynamic(() => import('@/components/RegionalMap'), {
  ssr: false,
  loading: () => <div className="skeleton" style={{ width: '100%', height: '100%' }} />,
})

export default function DashboardClient({
  totalEntries = 0,
  locationStats = [],
  mostCommonGenre = null,
  genreDistribution = [],
  mostFrequentTheme = null,
  themeFrequency = [],
  accuracyMetrics = null,
  exportRecords = [],
  genreTitles = {},
}: {
  totalEntries?: number
  locationStats?: LocationStat[]
  mostCommonGenre?: GenreStat | null
  genreDistribution?: GenreStat[]
  mostFrequentTheme?: ThemeStat | null
  themeFrequency?: ThemeStat[]
  accuracyMetrics?: AccuracyMetrics | null
  exportRecords?: ExportRecord[]
  genreTitles?: Record<string, string>
}) {
  const exportGenreLabel = (genre: string) => genreTitles[genre] || prettyCode(genre)
  const formatGenreLabel = (genre: string) => pluralTitle(exportGenreLabel(genre))
  const { t } = useLanguage()
  // Same brand palette as the rest of the dashboard, cycled if there are ever
  // more genres archived than colors — never a hardcoded set of genres/shares.
  const GENRE_COLORS = ['#8F000D', '#f1b80d', '#18181b', '#7f7370', '#0ea5e9', '#16a34a']
  const genreConicGradient = (() => {
    if (genreDistribution.length === 0) return 'conic-gradient(#e5e7eb 0% 100%)'
    let cursor = 0
    const stops = genreDistribution.map((g, i) => {
      const start = cursor
      cursor += g.percent
      return `${GENRE_COLORS[i % GENRE_COLORS.length]} ${start}% ${i === genreDistribution.length - 1 ? 100 : cursor}%`
    })
    return `conic-gradient(${stops.join(', ')})`
  })()
  const topLocations = locationStats.slice(0, 5)
  const unmappedCount = locationStats.filter(l => !l.coords).reduce((n, l) => n + l.count, 0)

  const downloadThemeDataset = () => {
    const header = 'theme,entries_tagged\n'
    const rows = themeFrequency.map(t => `${formatThemeLabel(t.theme)},${t.count}`).join('\n')
    const blob = new Blob([header + rows], { type: 'text/csv;charset=utf-8;' })
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    link.download = 'manobolit-theme-frequency.csv'
    link.click()
    URL.revokeObjectURL(url)
  }

  // Human-readable headers, in a logical reading order (identity →
  // classification → content → provenance → location → media → internal
  // reference last), rather than the raw camelCase field names.
  const EXPORT_HEADERS = [
    'No.', 'Title', 'Manobo Title', 'English Title', 'Type', 'Genre (Eugenio 1996)',
    'Themes (Andres 1985)', 'Cultural Elements',
    'Transcription (Manobo)', 'Translation (English)', 'Translation (Bisaya/Cebuano)',
    'Source', 'Year Collected', 'Narrator',
    'Community/Sitio', 'Barangay', 'Municipality', 'Province',
    'Audio Recording URL', 'Record ID',
  ]

  const buildExportRow = (record: ExportRecord, index: number): (string | number)[] => [
    index + 1,
    record.title,
    record.manoboTitle,
    record.englishTitle,
    TYPE_LABELS[record.type] || record.type,
    exportGenreLabel(record.genre),
    record.themes.split('; ').filter(Boolean).map(formatThemeLabel).join('; '),
    record.culturalElements,
    record.transcription,
    record.translation,
    record.bisayaTranslation,
    record.source,
    record.yearCollected,
    record.narrator,
    record.communityLocation,
    record.barangay,
    record.municipality,
    record.province,
    record.audioFile,
    record.id,
  ]

  const downloadCulturalHeritageRecords = () => {
    if (exportRecords.length === 0) return
    // CRLF line endings + a UTF-8 BOM keep this opening cleanly (correct
    // column alignment, no mojibake on Manobo/Bisaya diacritics) in Excel,
    // not just in browsers/Sheets.
    const header = EXPORT_HEADERS.map(csvCell).join(',')
    const rows = exportRecords.map((record, i) => buildExportRow(record, i).map(csvCell).join(','))
    const csv = [header, ...rows].join('\r\n')
    const blob = new Blob(['﻿' + csv], { type: 'text/csv;charset=utf-8;' })
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    link.download = `manobolit-cultural-heritage-records-${new Date().toISOString().slice(0, 10)}.csv`
    link.click()
    URL.revokeObjectURL(url)
  }

  // Same records as the CSV, as structured JSON (themes/cultural elements as arrays) for research reuse.
  const downloadCulturalHeritageJson = () => {
    if (exportRecords.length === 0) return
    const split = (v: string) => (v || '').split('; ').map(x => x.trim()).filter(Boolean)
    const payload = {
      dataset: 'ManoboLit Archive — Agusan Manobo Oral Literature and Folk Songs',
      exportedAt: new Date().toISOString(),
      taxonomies: { genre: 'Eugenio (1996)', themes: 'Andres (1985)' },
      count: exportRecords.length,
      records: exportRecords.map((r, i) => ({
        no: i + 1,
        id: r.id,
        title: r.title,
        manoboTitle: r.manoboTitle,
        englishTitle: r.englishTitle,
        type: TYPE_LABELS[r.type] || r.type,
        genre: r.genre,
        genreLabel: exportGenreLabel(r.genre),
        themes: split(r.themes),
        culturalElements: split(r.culturalElements),
        transcription: r.transcription,
        translation: r.translation,
        bisayaTranslation: r.bisayaTranslation,
        source: r.source,
        yearCollected: r.yearCollected,
        narrator: r.narrator,
        location: {
          community: r.communityLocation,
          barangay: r.barangay,
          municipality: r.municipality,
          province: r.province,
        },
        audioFile: r.audioFile,
      })),
    }
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json;charset=utf-8;' })
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    link.download = `manobolit-cultural-heritage-records-${new Date().toISOString().slice(0, 10)}.json`
    link.click()
    URL.revokeObjectURL(url)
  }

  return (
    <div className="w-full bg-[var(--bg-main)] text-[var(--text-primary)]" style={{ minHeight: '100vh', fontFamily: 'Inter, sans-serif' }}>
      <div className="w-full px-6 md:px-8 py-8">

        {/* Top Header Section (Full Width, matches classification page header) */}
        <div style={{ marginBottom: '32px' }}>
          <div className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-4">
            <div>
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
                {t('dash_badge')}
              </div>

              {/* Page Title */}
              <h1
                style={{
                  margin: '0 0 16px 0',
                  fontSize: 'clamp(28px, 5vw, 44px)',
                  fontWeight: 700,
                  fontFamily: "'Playfair Display', Georgia, serif",
                  lineHeight: 1.1,
                  color: 'var(--text-primary)'
                }}
              >
                {t('dash_title')}
              </h1>

              <p
                style={{
                  fontSize: '14px',
                  color: 'var(--text-secondary)',
                  lineHeight: 1.6,
                  margin: '0'
                }}
              >
                {t('dash_subtitle')}
              </p>
            </div>

            <div className="flex flex-wrap gap-2 flex-shrink-0">
              <button
                onClick={downloadCulturalHeritageRecords}
                disabled={exportRecords.length === 0}
                className="btn-anim flex-shrink-0"
                style={{
                  display: 'inline-flex', alignItems: 'center', gap: '8px',
                  padding: '11px 18px',
                  background: 'var(--brand-accent)',
                  color: '#fff',
                  border: 'none',
                  fontSize: '12px',
                  fontWeight: 700,
                  letterSpacing: '0.03em',
                  cursor: exportRecords.length === 0 ? 'not-allowed' : 'pointer',
                  opacity: exportRecords.length === 0 ? 0.5 : 1,
                }}
                title={t('dash_export_btn')}
              >
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
                  <polyline points="7 10 12 15 17 10" />
                  <line x1="12" y1="15" x2="12" y2="3" />
                </svg>
                {t('dash_export_btn')} · CSV
              </button>
              <button
                onClick={downloadCulturalHeritageJson}
                disabled={exportRecords.length === 0}
                className="btn-anim flex-shrink-0"
                style={{
                  display: 'inline-flex', alignItems: 'center', gap: '8px',
                  padding: '11px 18px',
                  background: 'transparent',
                  color: 'var(--brand-accent)',
                  border: '1px solid var(--brand-accent)',
                  fontSize: '12px',
                  fontWeight: 700,
                  letterSpacing: '0.03em',
                  cursor: exportRecords.length === 0 ? 'not-allowed' : 'pointer',
                  opacity: exportRecords.length === 0 ? 0.5 : 1,
                }}
                title={t('dash_export_btn')}
              >
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
                  <polyline points="7 10 12 15 17 10" />
                  <line x1="12" y1="15" x2="12" y2="3" />
                </svg>
                {t('dash_export_btn')} · JSON
              </button>
            </div>
          </div>
        </div>

        {/* Separator Line */}
        <hr style={{ border: 'none', borderTop: '1px solid var(--border-color)', margin: '32px 0 24px 0' }} />

        <div className="flex flex-col lg:flex-row gap-8">

          {/* RIGHT MAIN PANEL: RESEARCH DASHBOARD CONTENT */}
          <main className="flex-1 flex flex-col gap-6">

            {/* Stats Cards Row */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-6">

              {/* Total Entries Card */}
              <div
                className="bg-[var(--bg-surface)] p-5 flex flex-col justify-between stagger-item card-hover"
                style={{
                  border: '1px solid #fee2e2',
                  borderTop: '4px solid #8F000D',
                  borderRadius: '0px',
                  boxShadow: '0 4px 6px -1px rgba(0, 0, 0, 0.03)'
                }}
              >
                <div>
                  <span style={{ fontSize: '9px', fontWeight: 800, color: 'var(--text-muted)', letterSpacing: '0.05em' }}>TOTAL ENTRIES</span>
                  <div style={{ display: 'flex', alignItems: 'baseline', gap: '8px', marginTop: '6px' }}>
                    <span
                      style={{
                        fontSize: '36px',
                        fontWeight: 700,
                        color: 'var(--text-primary)',
                        fontFamily: "'Playfair Display', Georgia, serif"
                      }}
                    >
                      <CountUp value={totalEntries} />
                    </span>
                  </div>
                </div>
                <span style={{ fontSize: '10px', color: 'var(--text-muted)', marginTop: '8px', fontWeight: 500 }}>Preserved oral narratives</span>
              </div>

              {/* Most Common Genre Card */}
              <div
                className="bg-[var(--bg-surface)] p-5 flex flex-col justify-between stagger-item card-hover"
                style={{
                  border: '1px solid #fef3c7',
                  borderTop: '4px solid #f1b80d',
                  borderRadius: '0px',
                  boxShadow: '0 4px 6px -1px rgba(0, 0, 0, 0.03)'
                }}
              >
                <div>
                  <span style={{ fontSize: '9px', fontWeight: 800, color: 'var(--text-muted)', letterSpacing: '0.05em' }}>MOST COMMON GENRE</span>
                  <div style={{ marginTop: '6px' }}>
                    <span
                      style={{
                        fontSize: '32px',
                        fontWeight: 700,
                        color: 'var(--text-primary)',
                        fontFamily: "'Playfair Display', Georgia, serif"
                      }}
                    >
                      {mostCommonGenre ? formatGenreLabel(mostCommonGenre.genre) : '—'}
                    </span>
                  </div>
                </div>
                <span style={{ fontSize: '10px', color: 'var(--text-muted)', marginTop: '8px', fontWeight: 500 }}>
                  {mostCommonGenre
                    ? `Representing ${mostCommonGenre.percent}% of archive (${mostCommonGenre.count} ${mostCommonGenre.count === 1 ? 'entry' : 'entries'})`
                    : 'No entries yet'}
                </span>
              </div>

              {/* Most Frequent Theme Card */}
              <div
                className="bg-[var(--bg-surface)] p-5 flex flex-col justify-between stagger-item card-hover"
                style={{
                  border: '1px solid #fee2e2',
                  borderTop: '4px solid #8F000D',
                  borderRadius: '0px',
                  boxShadow: '0 4px 6px -1px rgba(0, 0, 0, 0.03)'
                }}
              >
                <div>
                  <span style={{ fontSize: '9px', fontWeight: 800, color: 'var(--text-muted)', letterSpacing: '0.05em' }}>MOST FREQUENT THEME</span>
                  <div style={{ marginTop: '6px' }}>
                    <span
                      style={{
                        fontSize: '32px',
                        fontWeight: 700,
                        color: 'var(--text-primary)',
                        fontFamily: "'Playfair Display', Georgia, serif"
                      }}
                    >
                      {mostFrequentTheme ? formatThemeLabel(mostFrequentTheme.theme) : '—'}
                    </span>
                  </div>
                </div>
                <span style={{ fontSize: '10px', color: 'var(--text-muted)', marginTop: '8px', fontWeight: 500 }}>
                  {mostFrequentTheme
                    ? `Tagged in ${mostFrequentTheme.count} ${mostFrequentTheme.count === 1 ? 'entry' : 'entries'}`
                    : 'No entries yet'}
                </span>
              </div>

            </div>

            {/* Middle Row: Charts */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">

              {/* Genre Distribution Card */}
              <div
                className="bg-[var(--bg-surface)] p-6 flex flex-col justify-between scroll-reveal card-hover"
                style={{
                  border: '1px solid var(--border-color)',
                  borderRadius: '0px',
                  minHeight: '340px',
                  boxShadow: '0 4px 6px -1px rgba(0, 0, 0, 0.02)'
                }}
              >
                <div>
                  <h3
                    style={{
                      margin: '0 0 4px 0',
                      fontSize: '20px',
                      fontWeight: 700,
                      color: 'var(--text-primary)',
                      fontFamily: "'Playfair Display', Georgia, serif"
                    }}
                  >
                    Genre Distribution
                  </h3>
                  <span style={{ fontSize: '10px', color: 'var(--text-muted)', fontWeight: 500 }}>
                    According to Eugenio (1996) Classification
                  </span>
                </div>

                {/* Donut Chart and Legend — built from the real per-genre counts
                    passed in as genreDistribution, not a fixed set of shares */}
                <div style={{ display: 'flex', flexDirection: 'column', gap: '24px', marginTop: '20px' }}>
                  {/* Donut built with a CSS conic-gradient so its slices always
                      match genreDistribution exactly, however many genres exist */}
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', height: '130px', position: 'relative' }}>
                    <div
                      style={{
                        width: '130px',
                        height: '130px',
                        borderRadius: '28px',
                        background: genreConicGradient,
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                      }}
                    >
                      <div
                        style={{
                          width: '66px',
                          height: '66px',
                          borderRadius: '16px',
                          background: 'var(--bg-surface)',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          fontSize: '8px',
                          fontWeight: 800,
                          letterSpacing: '0.08em',
                          color: '#18181b',
                          fontFamily: 'Inter, sans-serif',
                        }}
                      >
                        GENRES
                      </div>
                    </div>
                  </div>

                  {/* Vertical Legend — one row per genre actually present in the archive */}
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', borderTop: '1px solid #f1f5f9', paddingTop: '16px' }}>
                    {genreDistribution.length > 0 ? (
                      genreDistribution.map((g, i) => (
                        <div key={g.genre} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', fontSize: '11px', fontWeight: 600 }}>
                          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                            <div style={{ width: '10px', height: '10px', background: GENRE_COLORS[i % GENRE_COLORS.length] }} />
                            <span style={{ color: 'var(--text-secondary)' }}>{formatGenreLabel(g.genre)}</span>
                          </div>
                          <span style={{ color: 'var(--text-primary)', fontWeight: 700 }}>{g.percent}% ({g.count})</span>
                        </div>
                      ))
                    ) : (
                      <div style={{ fontSize: '12px', color: 'var(--text-muted)', fontStyle: 'italic' }}>No entries classified yet.</div>
                    )}
                  </div>
                </div>
              </div>

              {/* Theme Frequency Card */}
              <div
                className="bg-[var(--bg-surface)] p-6 flex flex-col justify-start scroll-reveal card-hover"
                style={{
                  border: '1px solid var(--border-color)',
                  borderRadius: '0px',
                  minHeight: '340px',
                  boxShadow: '0 4px 6px -1px rgba(0, 0, 0, 0.02)'
                }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
                  <div>
                    <h3
                      style={{
                        margin: '0 0 4px 0',
                        fontSize: '20px',
                        fontWeight: 700,
                        color: 'var(--text-primary)',
                        fontFamily: "'Playfair Display', Georgia, serif"
                      }}
                    >
                      Theme Frequency
                    </h3>
                    <span style={{ fontSize: '10px', color: 'var(--text-muted)', fontWeight: 500 }}>
                      Taxonomy based on Andres (1985)
                    </span>
                  </div>

                  {/* Download Icon */}
                  <button
                    onClick={downloadThemeDataset}
                    disabled={themeFrequency.length === 0}
                    className="text-[var(--text-muted)] hover:text-[#8F000D] transition-colors p-1 disabled:opacity-40 disabled:cursor-not-allowed btn-anim"
                    title="Download Theme Dataset (CSV)"
                  >
                    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                      <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
                      <polyline points="7 10 12 15 17 10" />
                      <line x1="12" y1="15" x2="12" y2="3" />
                    </svg>
                  </button>
                </div>

                {/* Progress bars list — real per-theme entry counts, relative to the most frequent theme */}
                <div style={{ display: 'flex', flexDirection: 'column', gap: '16px', margin: '20px 0 0 0' }}>
                  {themeFrequency.length > 0 ? (
                    themeFrequency.map(theme => (
                      <div key={theme.theme}>
                        <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '11px', fontWeight: 600, marginBottom: '6px' }}>
                          <span style={{ color: 'var(--text-primary)' }}>{formatThemeLabel(theme.theme)}</span>
                          <span style={{ color: 'var(--text-muted)' }}>{theme.count} {theme.count === 1 ? 'entry' : 'entries'}</span>
                        </div>
                        <div style={{ height: '6px', background: '#fee2e2', position: 'relative' }}>
                          <div style={{ height: '100%', width: `${theme.percent}%`, background: '#8F000D', transition: 'width 0.8s var(--ease-out-smooth, ease-out)' }} />
                        </div>
                      </div>
                    ))
                  ) : (
                    <span style={{ fontSize: '12px', color: 'var(--text-muted)', fontStyle: 'italic' }}>No entries yet</span>
                  )}
                </div>
              </div>

            </div>

            {/* Bottom Row: Combined Map & Rankings, and Accuracy */}
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">

              {/* Combined Regional Heatmap and Municipality Rank Card */}
              <div
                className="col-span-1 lg:col-span-2 bg-[var(--bg-surface)] flex flex-col md:flex-row justify-between scroll-reveal card-hover"
                style={{
                  border: '1px solid var(--border-color)',
                  borderRadius: '0px',
                  minHeight: '290px',
                  boxShadow: '0 4px 6px -1px rgba(0, 0, 0, 0.02)'
                }}
              >
                {/* Left Part: Regional Heatmap */}
                <div style={{ flex: 1.8, padding: '20px', display: 'flex', flexDirection: 'column' }}>
                  <div>
                    <h3
                      style={{
                        margin: '0 0 2px 0',
                        fontSize: '18px',
                        fontWeight: 700,
                        color: 'var(--text-primary)',
                        fontFamily: "'Playfair Display', Georgia, serif"
                      }}
                    >
                      Regional Heatmap
                    </h3>
                    <span style={{ fontSize: '10px', color: 'var(--text-muted)', fontWeight: 500 }}>
                      Frequency by Location in Agusan del Sur
                    </span>
                  </div>

                  {/* Real interactive map (Leaflet + OpenStreetMap) — markers plot verified coordinates only */}
                  <div
                    style={{
                      flex: 1,
                      minHeight: '240px',
                      marginTop: '12px',
                      position: 'relative',
                      isolation: 'isolate',
                      zIndex: 0,
                      overflow: 'hidden',
                      background: '#f8fafc',
                      border: '1px solid var(--border-color)'
                    }}
                  >
                    <RegionalMap locationStats={locationStats} />
                  </div>
                  <div style={{ fontSize: '10px', color: 'var(--text-muted)', marginTop: '6px' }}>
                    Circle size and number = entries per barangay · coordinates: PhilAtlas
                    {unmappedCount > 0 && ` · ${unmappedCount} ${unmappedCount === 1 ? 'entry' : 'entries'} not mapped (no verified coordinates)`}
                  </div>
                </div>

                {/* Right Part: Municipality Rank (integrated, light beige background and responsive border) */}
                <div
                  className="border-t md:border-t-0 md:border-l border-[var(--border-color)]"
                  style={{
                    flex: 1,
                    padding: '20px',
                    background: 'var(--bg-main)',
                    display: 'flex',
                    flexDirection: 'column',
                    justifyContent: 'flex-start'
                  }}
                >
                  <div>
                    <span
                      style={{
                        fontSize: '10px',
                        fontWeight: 800,
                        color: 'var(--brand-accent)',
                        letterSpacing: '0.05em',
                        display: 'block',
                        marginBottom: '8px',
                        fontFamily: 'Inter, sans-serif'
                      }}
                    >
                      LOCATION RANK
                    </span>
                  </div>

                  {/* Ranking List — real per-location entry counts from the archive */}
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '14px', marginTop: '12px' }}>
                    {topLocations.length > 0 ? (
                      topLocations.map((loc, i) => (
                        <div
                          key={loc.location}
                          style={{
                            display: 'flex',
                            justifyContent: 'space-between',
                            fontSize: '12px',
                            fontWeight: 600,
                          }}
                        >
                          <span style={{ color: 'var(--text-secondary)' }}>{loc.location}</span>
                          <span style={{ color: i < 2 ? 'var(--brand-accent)' : 'var(--text-primary)', fontWeight: i < 2 ? 700 : 600 }}>
                            {loc.count}
                          </span>
                        </div>
                      ))
                    ) : (
                      <span style={{ fontSize: '12px', color: 'var(--text-muted)', fontStyle: 'italic' }}>
                        No entries yet
                      </span>
                    )}
                  </div>
                </div>
              </div>

              {/* System Accuracy Card */}
              <div
                className="bg-[var(--bg-surface)] p-6 flex flex-col justify-between scroll-reveal card-hover"
                style={{
                  border: '1px solid var(--border-color)',
                  borderRadius: '0px',
                  minHeight: '280px',
                  boxShadow: '0 4px 6px -1px rgba(0, 0, 0, 0.02)'
                }}
              >
                <div>
                  <h3
                    style={{
                      margin: '0 0 4px 0',
                      fontSize: '24px',
                      fontWeight: 700,
                      color: 'var(--text-primary)',
                      fontFamily: "'Playfair Display', Georgia, serif"
                    }}
                  >
                    Accuracy on the Archive Entries
                  </h3>
                  <span style={{ fontSize: '11px', color: 'var(--text-muted)', fontWeight: 500, letterSpacing: '0.02em' }}>
                    {accuracyMetrics?.method || 'Not evaluated yet — upload a model trained in the Colab notebook'}
                  </span>
                </div>

                {/* Flat-top Portal Arch Gauge */}
                <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', margin: '14px 0', position: 'relative' }}>
                  <svg width="150" height="95" viewBox="0 0 140 90">
                    {/* Background track (arch) */}
                    <path
                      d="M 25 85 L 25 35 A 20 20 0 0 1 45 15 L 95 15 A 20 20 0 0 1 115 35 L 115 85"
                      fill="none"
                      style={{ stroke: 'var(--bg-main)' }}
                      strokeWidth="14"
                      strokeLinecap="butt"
                    />
                    {/* Wedge indicator — a stylized marker rather than a
                        literal needle, since this arch isn't a simple
                        circular gauge; the number beside it is the exact,
                        freshly-computed figure. */}
                    <polygon
                      points="108,70 122,60 122,85 108,85"
                      fill="var(--brand-accent)"
                    />
                  </svg>
                  {/* Gauge value overlays */}
                  <div style={{ position: 'absolute', top: '28px', left: 0, right: 0, display: 'flex', flexDirection: 'column', alignItems: 'center' }}>
                    <span
                      style={{
                        fontSize: '34px',
                        fontWeight: 700,
                        color: 'var(--text-primary)',
                        fontFamily: "'Playfair Display', Georgia, serif",
                        lineHeight: 1
                      }}
                    >
                      {accuracyMetrics ? (
                        <>
                          {(accuracyMetrics.accuracy * 100).toFixed(1)}<span style={{ fontSize: '18px', verticalAlign: 'super', marginLeft: '2px', fontWeight: 600 }}>%</span>
                        </>
                      ) : '—'}
                    </span>
                  </div>
                  {/* Below the arch (not inside it), so the longer label does not run into the marker */}
                  <span
                    style={{
                      fontSize: '9px',
                      fontWeight: 800,
                      color: 'var(--text-muted)',
                      letterSpacing: '0.08em',
                      marginTop: '6px',
                      fontFamily: 'Inter, sans-serif'
                    }}
                  >
                    {accuracyMetrics ? `IN-SAMPLE · LOOCV, N=${accuracyMetrics.sampleSize}` : 'NOT EVALUATED'}
                  </span>
                </div>

                <hr style={{ border: 'none', borderTop: '1px solid #f1f5f9', margin: '12px 0 8px 0' }} />

                {/* Bottom Accuracy Metrics Details */}
                <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '12px', fontWeight: 500 }}>
                    <span style={{ color: 'var(--text-primary)' }}>Precision (Macro)</span>
                    <span style={{ color: 'var(--text-primary)', fontWeight: 700 }}>{accuracyMetrics ? accuracyMetrics.precision.toFixed(3) : '—'}</span>
                  </div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '12px', fontWeight: 500 }}>
                    <span style={{ color: 'var(--text-primary)' }}>Recall (Macro)</span>
                    <span style={{ color: 'var(--text-primary)', fontWeight: 700 }}>{accuracyMetrics ? accuracyMetrics.recall.toFixed(3) : '—'}</span>
                  </div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '12px', fontWeight: 500 }}>
                    <span style={{ color: 'var(--text-primary)' }}>F1 Score (Macro)</span>
                    <span style={{ color: 'var(--text-primary)', fontWeight: 700 }}>{accuracyMetrics ? accuracyMetrics.f1.toFixed(3) : '—'}</span>
                  </div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '12px', fontWeight: 500 }}>
                    <span style={{ color: 'var(--text-primary)' }}>Trained Samples</span>
                    <span style={{ color: 'var(--text-primary)', fontWeight: 700 }}>{accuracyMetrics?.trainedSamples ?? '—'}</span>
                  </div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '12px', fontWeight: 500 }}>
                    <span style={{ color: 'var(--text-primary)' }} title="Character 3–5-grams and words used by the model as features. Not a count of Manobo words.">Model features (not words)</span>
                    <span style={{ color: 'var(--text-primary)', fontWeight: 700 }}>{accuracyMetrics?.vocabularySize?.toLocaleString('en-US') ?? '—'}</span>
                  </div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '11px', color: 'var(--text-muted)' }}>
                    <span>Last Retrained</span>
                    <span style={{ fontWeight: 600 }}>
                      {accuracyMetrics?.lastRetrainTime ? new Date(accuracyMetrics.lastRetrainTime).toLocaleDateString() : '—'}
                    </span>
                  </div>
                  <div style={{ fontSize: '11px', color: 'var(--text-muted)', marginTop: '4px', fontStyle: 'italic', lineHeight: 1.5 }}>
                    {accuracyMetrics ? (
                      <>
                        Leave-one-out cross-validation on the {accuracyMetrics.sampleSize} verified archive entries, computed when the model was trained.
                        {' '}<strong>Not an independent test:</strong> the rule keywords, the rule weight and the threshold were set using these same entries, so these figures are optimistic.
                        {accuracyMetrics.rulesOnlyAccuracy !== undefined && accuracyMetrics.mlOnlyAccuracy !== undefined &&
                          ` On the same basis: rules alone ${(accuracyMetrics.rulesOnlyAccuracy * 100).toFixed(1)}% · ML alone ${(accuracyMetrics.mlOnlyAccuracy * 100).toFixed(1)}%.`}
                        {accuracyMetrics.coverage !== undefined && accuracyMetrics.answeredAccuracy !== undefined &&
                          ` It answers ${Math.round(accuracyMetrics.coverage * 100)}% of the entries (the rest go to human review) and is right on ${Math.round(accuracyMetrics.answeredAccuracy * 100)}% of those.`}
                        {accuracyMetrics.strict && accuracyMetrics.strict.hybrid !== undefined && (
                          <span data-testid="dashboard-strict-estimate" style={{ display: 'block', marginTop: '6px', fontStyle: 'normal', color: 'var(--text-secondary)' }}>
                            <strong>Stricter estimate</strong> (saved evaluation run {accuracyMetrics.strict.runId}, {accuracyMetrics.strict.date.slice(0, 10)}; keywords that occur only in the held-out entry removed):
                            {` rules + ML ${(accuracyMetrics.strict.hybrid * 100).toFixed(1)}%`}
                            {accuracyMetrics.strict.rulesOnly !== undefined && ` · rules alone ${(accuracyMetrics.strict.rulesOnly * 100).toFixed(1)}%`}
                            {accuracyMetrics.strict.mlOnly !== undefined && ` · ML alone ${(accuracyMetrics.strict.mlOnly * 100).toFixed(1)}%`}
                            {accuracyMetrics.holdout
                              ? `. Still evaluated on the same ${accuracyMetrics.strict.n} training entries.`
                              : `. Still the same ${accuracyMetrics.strict.n} entries; no independent test set exists yet.`}
                          </span>
                        )}
                        {accuracyMetrics.holdout && accuracyMetrics.holdout.hybrid !== undefined && (
                          <span
                            data-testid="dashboard-holdout-estimate"
                            style={{
                              display: 'block',
                              marginTop: '8px',
                              padding: '8px 10px',
                              borderRadius: '6px',
                              background: 'rgba(16, 185, 129, 0.08)',
                              border: '1px solid rgba(16, 185, 129, 0.25)',
                              fontStyle: 'normal',
                              color: 'var(--text-primary)',
                            }}
                          >
                            <strong>Independent Hold-Out Test</strong> (run {accuracyMetrics.holdout.runId}, {accuracyMetrics.holdout.date.slice(0, 10)}; <strong>N={accuracyMetrics.holdout.n}</strong> unseen pieces outside the {accuracyMetrics.holdout.trainedOn} training entries):
                            {` Hybrid ${(accuracyMetrics.holdout.hybrid * 100).toFixed(1)}%`}
                            {accuracyMetrics.holdout.macroF1 !== undefined && ` (macro-F1 ${accuracyMetrics.holdout.macroF1.toFixed(3)})`}
                            {accuracyMetrics.holdout.coverage !== undefined && accuracyMetrics.holdout.answeredAccuracy !== undefined &&
                              ` · answers ${Math.round(accuracyMetrics.holdout.coverage * 100)}% (routes low-confidence items to Human Review), ${Math.round(accuracyMetrics.holdout.answeredAccuracy * 100)}% accurate on answered`}
                            {accuracyMetrics.holdout.mlOnly !== undefined && ` · ML alone ${(accuracyMetrics.holdout.mlOnly * 100).toFixed(1)}%`}
                            {accuracyMetrics.holdout.rulesOnly !== undefined && ` · rules alone ${(accuracyMetrics.holdout.rulesOnly * 100).toFixed(1)}%`}
                            {accuracyMetrics.holdout.majority !== undefined && ` · majority baseline ${(accuracyMetrics.holdout.majority * 100).toFixed(1)}%`}
                            {'.'}
                          </span>
                        )}
                      </>
                    ) : 'No evaluation has been recorded yet.'}
                  </div>
                </div>

              </div>

            </div>

          </main>

        </div>
      </div>
    </div>
  )
}
