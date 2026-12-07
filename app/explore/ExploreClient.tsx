'use client'

import { useState, useMemo, useEffect, useCallback } from 'react'
import { useRouter, useSearchParams } from 'next/navigation'
import Link from 'next/link'
import { useAudio } from '@/lib/context/AudioContext'
import { useToast } from '@/lib/context/ToastContext'
import { useLanguage } from '@/lib/context/LanguageContext'

interface Entry {
  id: string
  title: string
  manoboTitle?: string | null
  englishTitle?: string | null
  type: string // "ORAL_LITERATURE" | "FOLK_SONG"
  content: string
  transcription?: string | null
  genre: string
  themes: string[]
  culturalElements: string[]
  audioFile?: string | null
  audioDuration?: number | null
  confidence?: number
  narrator?: string | null
  singer?: string | null
  communityLocation?: string | null
  municipality?: string | null
  barangay?: string | null
  province?: string | null
  isPinned?: boolean
  sourceOrder?: number | null
}

interface FilterOption {
  key: string
  label: string
  count: number
  indent?: boolean
}

const norm = (s?: string | null) => (s || '').trim().toUpperCase()

/** "LOVE_AND_RELATIONSHIPS" → "Love & Relationships" (used when a code has no taxonomy title) */
const prettifyCode = (code: string) =>
  code
    .split('_')
    .map(w => w.charAt(0) + w.slice(1).toLowerCase())
    .join(' ')
    .replace(/ And /g, ' & ')

/** Counts values across entries; most frequent first */
function countOptions(values: string[], label: (key: string) => string): FilterOption[] {
  const counts = new Map<string, number>()
  values.map(norm).filter(Boolean).forEach(v => counts.set(v, (counts.get(v) || 0) + 1))
  return Array.from(counts, ([key, count]) => ({ key, label: label(key), count })).sort(
    (a, b) => b.count - a.count || a.label.localeCompare(b.label)
  )
}

const locationKeys = (e: Entry) => [`M:${norm(e.municipality)}`, `B:${norm(e.municipality)}|${norm(e.barangay)}`]

function FilterCheckbox({ option, checked, onToggle }: { option: FilterOption; checked: boolean; onToggle: () => void }) {
  return (
    <label
      className="flex items-center gap-2.5 text-xs font-semibold text-[var(--text-secondary)] cursor-pointer select-none py-0.5"
      style={option.indent ? { paddingLeft: '18px' } : undefined}
    >
      <input type="checkbox" checked={checked} onChange={onToggle} className="sr-only" />
      <div
        style={{
          width: '14px',
          height: '14px',
          border: checked ? 'none' : '1px solid var(--border-hover)',
          background: checked ? '#8F000D' : 'transparent',
          borderRadius: '0px',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          flexShrink: 0,
          transition: 'background-color 0.15s ease, border-color 0.15s ease',
        }}
      >
        {checked && (
          <svg className="check-pop" width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="#ffffff" strokeWidth="4">
            <polyline points="20 6 9 17 4 12" />
          </svg>
        )}
      </div>
      <span>
        {option.label} <span style={{ color: 'var(--text-muted)', fontWeight: 500 }}>({option.count})</span>
      </span>
    </label>
  )
}

export default function ExploreClient({
  initialEntries,
  categoryLabels = {},
}: {
  initialEntries: Entry[]
  categoryLabels?: Record<string, string>
}) {
  const router = useRouter()
  const searchParams = useSearchParams()
  const { t } = useLanguage()

  const { playTrack, currentTrack, isPlaying, togglePlay } = useAudio()
  const { showToast } = useToast()

  // Active category button (GENRES, KEYWORDS, THEMES, LOCATIONS)
  const [activeCategory, setActiveCategory] = useState<'GENRES' | 'KEYWORDS' | 'THEMES' | 'LOCATIONS'>('GENRES')

  // Interactive genre filters — start unchecked so "Apply Filters" only narrows
  // results the user actually selected, never a filter they never touched.
  const [selectedGenres, setSelectedGenres] = useState<string[]>([])
  const [selectedThemes, setSelectedThemes] = useState<string[]>([])
  const [selectedLocations, setSelectedLocations] = useState<string[]>([])

  // Applied filters (empty on load so all items are shown by default)
  const [appliedGenres, setAppliedGenres] = useState<string[]>([])
  const [appliedThemes, setAppliedThemes] = useState<string[]>([])
  const [appliedLocations, setAppliedLocations] = useState<string[]>([])

  // Mobile filter collapse toggle
  const [isMobileFiltersOpen, setIsMobileFiltersOpen] = useState(false)

  // Local page state
  const [page, setPage] = useState(1)

  // Sync page state with search input
  const search = searchParams.get('search') || ''
  const [searchInput, setSearchInput] = useState(search)

  // Sync state helper to update URL (via replaceState) and sessionStorage so
  // navigating back to Explorer immediately restores the user's exact state.
  const syncStateToUrlAndStorage = useCallback((
    nextGenres: string[],
    nextThemes: string[],
    nextLocations: string[],
    nextCategory: string,
    nextSearch: string,
    nextPage: number
  ) => {
    if (typeof window === 'undefined') return

    const params = new URLSearchParams()
    if (nextGenres.length > 0) params.set('genres', nextGenres.join(','))
    if (nextThemes.length > 0) params.set('themes', nextThemes.join(','))
    if (nextLocations.length > 0) params.set('locations', nextLocations.join(','))
    if (nextCategory && nextCategory !== 'GENRES') params.set('category', nextCategory)
    if (nextSearch) params.set('search', nextSearch)
    if (nextPage > 1) params.set('page', String(nextPage))

    const newQuery = params.toString()
    const newRelativeUrl = newQuery ? `/explore?${newQuery}` : '/explore'
    window.history.replaceState(null, '', newRelativeUrl)

    try {
      sessionStorage.setItem('manobolit_last_explore_url', newRelativeUrl)
      sessionStorage.setItem(
        'manobolit_explore_state',
        JSON.stringify({
          appliedGenres: nextGenres,
          appliedThemes: nextThemes,
          appliedLocations: nextLocations,
          activeCategory: nextCategory,
          search: nextSearch,
          page: nextPage,
        })
      )
    } catch (e) {
      // ignore storage errors
    }
  }, [])

  // Hydrate filters from URL search params on mount or param change
  useEffect(() => {
    const genresParam = searchParams.get('genres') || searchParams.get('genre')
    const themesParam = searchParams.get('themes') || searchParams.get('theme')
    const locsParam = searchParams.get('locations') || searchParams.get('location')
    const catParam = searchParams.get('category')
    const searchParam = searchParams.get('search')
    const pageParam = searchParams.get('page')

    const hasAnyParam = Boolean(genresParam || themesParam || locsParam || catParam || (searchParam !== null && searchParam !== '') || pageParam)

    if (hasAnyParam) {
      if (genresParam) {
        const gList = genresParam.split(',').map(s => s.trim().toUpperCase()).filter(Boolean)
        setSelectedGenres(gList)
        setAppliedGenres(gList)
      } else {
        setSelectedGenres([])
        setAppliedGenres([])
      }

      if (themesParam) {
        const tList = themesParam.split(',').map(s => s.trim().toUpperCase()).filter(Boolean)
        setSelectedThemes(tList)
        setAppliedThemes(tList)
      } else {
        setSelectedThemes([])
        setAppliedThemes([])
      }

      if (locsParam) {
        const lList = locsParam.split(',').map(s => s.trim().toUpperCase()).filter(Boolean)
        setSelectedLocations(lList)
        setAppliedLocations(lList)
      } else {
        setSelectedLocations([])
        setAppliedLocations([])
      }

      if (catParam) {
        const upperCat = catParam.toUpperCase()
        if (['GENRES', 'KEYWORDS', 'THEMES', 'LOCATIONS'].includes(upperCat)) {
          setActiveCategory(upperCat as any)
        }
      }

      if (searchParam !== null) {
        setSearchInput(searchParam)
      }

      if (pageParam) {
        const p = parseInt(pageParam, 10)
        if (!isNaN(p) && p > 0) setPage(p)
      }
    } else {
      // Restore from sessionStorage if user clicked Back from another page
      try {
        const saved = sessionStorage.getItem('manobolit_explore_state')
        if (saved) {
          const parsed = JSON.parse(saved)
          if (parsed.appliedGenres?.length) {
            setSelectedGenres(parsed.appliedGenres)
            setAppliedGenres(parsed.appliedGenres)
          }
          if (parsed.appliedThemes?.length) {
            setSelectedThemes(parsed.appliedThemes)
            setAppliedThemes(parsed.appliedThemes)
          }
          if (parsed.appliedLocations?.length) {
            setSelectedLocations(parsed.appliedLocations)
            setAppliedLocations(parsed.appliedLocations)
          }
          if (parsed.activeCategory) {
            setActiveCategory(parsed.activeCategory)
          }
          if (parsed.search) {
            setSearchInput(parsed.search)
          }
          if (parsed.page) {
            setPage(parsed.page)
          }
        }
      } catch (e) {
        // ignore
      }
    }
  }, [searchParams])

  // Debounce search sync to URL and sessionStorage to prevent typing lag
  useEffect(() => {
    const handler = setTimeout(() => {
      const currentParam = searchParams.get('search') || ''
      if (searchInput !== currentParam) {
        syncStateToUrlAndStorage(appliedGenres, appliedThemes, appliedLocations, activeCategory, searchInput, page)
      }
    }, 250)
    return () => clearTimeout(handler)
  }, [searchInput, searchParams, appliedGenres, appliedThemes, appliedLocations, activeCategory, page, syncStateToUrlAndStorage])

  const handleSearchChange = (value: string) => {
    setSearchInput(value)
    setPage(1)
  }

  // Filter options come from the archive itself: every genre, theme and place that has entries
  const { genreOptions, themeOptions, locationOptions, validKeys } = useMemo(() => {
    const label = (code: string) => (categoryLabels[code] || prettifyCode(code)).split(' (')[0]
    const genreOptions = countOptions(initialEntries.map(e => e.genre), label)
    const themeOptions = countOptions(initialEntries.flatMap(e => e.themes || []), label)

    const municipalities = new Map<string, { label: string; count: number; barangays: Map<string, { label: string; count: number }> }>()
    for (const e of initialEntries) {
      const m = norm(e.municipality)
      if (!m) continue
      const mun = municipalities.get(m) || { label: (e.municipality || '').trim(), count: 0, barangays: new Map() }
      mun.count++
      const b = norm(e.barangay)
      if (b) {
        const brgy = mun.barangays.get(b) || { label: (e.barangay || '').trim(), count: 0 }
        brgy.count++
        mun.barangays.set(b, brgy)
      }
      municipalities.set(m, mun)
    }
    const locationOptions: FilterOption[] = Array.from(municipalities)
      .sort((a, b) => b[1].count - a[1].count || a[1].label.localeCompare(b[1].label))
      .flatMap(([m, mun]) => [
        { key: `M:${m}`, label: mun.label, count: mun.count },
        ...Array.from(mun.barangays)
          .sort((a, b) => b[1].count - a[1].count || a[1].label.localeCompare(b[1].label))
          .map(([b, brgy]) => ({ key: `B:${m}|${b}`, label: brgy.label, count: brgy.count, indent: true })),
      ])

    return {
      genreOptions,
      themeOptions,
      locationOptions,
      validKeys: {
        genres: new Set(genreOptions.map(o => o.key)),
        themes: new Set(themeOptions.map(o => o.key)),
        locations: new Set(locationOptions.map(o => o.key)),
      },
    }
  }, [initialEntries, categoryLabels])

  // Filter entries
  const filteredEntries = useMemo(() => {
    // Ignore filter keys that no longer exist in the archive (e.g. restored from an older session)
    const genres = appliedGenres.filter(k => validKeys.genres.has(k))
    const themes = appliedThemes.filter(k => validKeys.themes.has(k))
    const locations = appliedLocations.filter(k => validKeys.locations.has(k))
    const q = searchInput.trim().toLowerCase()
    const sorted = initialEntries.filter(entry => {
      // 1. Search filter
      if (q) {
        const matchText = [
          entry.title,
          entry.content,
          entry.manoboTitle || '',
          entry.englishTitle || '',
          entry.genre,
          ...(entry.themes || []),
        ].join(' ').toLowerCase()
        if (!matchText.includes(q)) return false
      }

      // 2. Genre filter
      if (genres.length > 0 && !genres.includes(norm(entry.genre))) return false

      // 3. Theme filter
      if (themes.length > 0 && !(entry.themes || []).some(t => themes.includes(norm(t)))) return false

      // 4. Location filter (municipality, or a barangay within it)
      if (locations.length > 0 && !locationKeys(entry).some(k => locations.includes(k))) return false

      return true
    })

    // Pinned entries (set by an admin) first. Pieces of the same type stay together (types in the order they
    // first appear) and follow their number in the source study (sourceOrder, set by an admin); then entries
    // with an audio recording; otherwise the original (newest first) order is kept.
    const position = new Map(sorted.map((e, i) => [e.id, i]))
    const typeRank = new Map<string, number>()
    sorted.forEach(e => { if (!typeRank.has(e.type)) typeRank.set(e.type, typeRank.size) })
    const order = (e: Entry) => e.sourceOrder ?? Number.MAX_SAFE_INTEGER
    return sorted.sort(
      (a, b) =>
        Number(!!b.isPinned) - Number(!!a.isPinned) ||
        typeRank.get(a.type)! - typeRank.get(b.type)! ||
        order(a) - order(b) ||
        Number(!!b.audioFile) - Number(!!a.audioFile) ||
        position.get(a.id)! - position.get(b.id)!
    )
  }, [initialEntries, searchInput, appliedGenres, appliedThemes, appliedLocations, validKeys])

  // Pagination calculations (5 per page to match mockup)
  const itemsPerPage = 5
  const totalPages = Math.ceil(filteredEntries.length / itemsPerPage)
  const paginatedEntries = useMemo(() => {
    const start = (page - 1) * itemsPerPage
    return filteredEntries.slice(start, start + itemsPerPage)
  }, [filteredEntries, page])

  const handlePlayClick = (e: React.MouseEvent, entry: Entry) => {
    e.preventDefault()
    e.stopPropagation()

    if (!entry.audioFile) {
      showToast('warning', 'No audio recording has been uploaded for this entry yet.')
      return
    }

    if (currentTrack?.entryId === entry.id) {
      togglePlay()
      return
    }

    const isFolkSong = entry.type === 'FOLK_SONG'
    playTrack({
      audioFile: entry.audioFile,
      title: entry.title,
      entryId: entry.id,
      // Credit the recorded performer (folk songs: the singer; oral literature: the narrator).
      // "AI Generated" is used only when no vocalist/narrator is on record (see Terms).
      singer: isFolkSong ? (entry.singer || 'AI Generated') : (entry.narrator || entry.singer || 'AI Generated'),
      narrator: isFolkSong ? (entry.singer || 'AI Generated') : (entry.narrator || entry.singer || 'AI Generated'),
      duration: entry.audioDuration ?? undefined,
      textToRecite: entry.transcription
    })
  }

  const toggleGenre = (genreKey: string) => {
    setSelectedGenres(prev => {
      const next = prev.includes(genreKey) ? prev.filter(g => g !== genreKey) : [...prev, genreKey]
      setAppliedGenres(next)
      setPage(1)
      syncStateToUrlAndStorage(next, appliedThemes, appliedLocations, activeCategory, searchInput, 1)
      return next
    })
  }

  const toggleTheme = (themeKey: string) => {
    setSelectedThemes(prev => {
      const next = prev.includes(themeKey) ? prev.filter(t => t !== themeKey) : [...prev, themeKey]
      setAppliedThemes(next)
      setPage(1)
      syncStateToUrlAndStorage(appliedGenres, next, appliedLocations, activeCategory, searchInput, 1)
      return next
    })
  }

  const toggleLocation = (locKey: string) => {
    setSelectedLocations(prev => {
      const next = prev.includes(locKey) ? prev.filter(l => l !== locKey) : [...prev, locKey]
      setAppliedLocations(next)
      setPage(1)
      syncStateToUrlAndStorage(appliedGenres, appliedThemes, next, activeCategory, searchInput, 1)
      return next
    })
  }

  const handleCategorySelect = (cat: 'GENRES' | 'KEYWORDS' | 'THEMES' | 'LOCATIONS') => {
    setActiveCategory(cat)
    syncStateToUrlAndStorage(appliedGenres, appliedThemes, appliedLocations, cat, searchInput, page)
  }

  const handlePageChange = (newPage: number) => {
    setPage(newPage)
    syncStateToUrlAndStorage(appliedGenres, appliedThemes, appliedLocations, activeCategory, searchInput, newPage)
  }

  const getEntryHref = (id: string) => {
    if (typeof window !== 'undefined') {
      const currentUrl = window.location.pathname + window.location.search
      return `/archive/${id}?from=${encodeURIComponent(currentUrl)}`
    }
    return `/archive/${id}`
  }

  return (
    <div className="w-full bg-[var(--bg-main)] text-[var(--text-primary)]" style={{ minHeight: '100vh', fontFamily: 'Inter, sans-serif' }}>
      <div className="w-full px-6 md:px-8 py-6 pb-28 lg:pb-6 lg:h-[calc(100vh-64px-75px)] lg:overflow-hidden">
        <div className="flex flex-col lg:flex-row gap-8 h-full">

          {/* MOBILE FILTER TOGGLE BUTTON (< lg) */}
          <div className="block lg:hidden w-full">
            <button
              type="button"
              onClick={() => setIsMobileFiltersOpen(prev => !prev)}
              className="w-full flex items-center justify-between py-2.5 px-4 font-bold text-xs btn-anim"
              style={{
                background: isMobileFiltersOpen ? 'var(--primary-red, #8F000D)' : 'var(--bg-surface)',
                color: isMobileFiltersOpen ? '#ffffff' : 'var(--brand-accent)',
                border: '1px solid var(--border-color)',
                borderLeft: '4px solid #8F000D',
                borderRadius: '0px',
              }}
            >
              <div className="flex items-center gap-2">
                <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <polygon points="22 3 2 3 10 12.46 10 19 14 21 14 12.46 22 3" />
                </svg>
                <span>{isMobileFiltersOpen ? t('exp_toggle_hide') : t('exp_toggle_show')}</span>
                {(appliedGenres.length + appliedThemes.length + appliedLocations.length) > 0 && (
                  <span className="bg-[#fee2e2] text-[#8F000D] px-2 py-0.5 rounded text-[10px] font-extrabold ml-1">
                    {appliedGenres.length + appliedThemes.length + appliedLocations.length} active
                  </span>
                )}
              </div>
              <span>{isMobileFiltersOpen ? '▲' : '▼'}</span>
            </button>
          </div>

          {/* LEFT SIDEBAR: FILTERS */}
          <aside className={`w-full lg:w-64 flex-shrink-0 lg:h-full lg:overflow-y-auto pr-2 ${isMobileFiltersOpen ? 'block' : 'hidden lg:block'}`} style={{ fontFamily: 'Inter, sans-serif' }}>
            <div className="border-b border-[var(--border-color)] pb-2 mb-4">
              <h2
                style={{
                  margin: 0,
                  fontSize: '28px',
                  fontWeight: 700,
                  color: 'var(--brand-accent)',
                  fontFamily: 'Cormorant Garamond, Georgia, serif'
                }}
              >
                {t('exp_filters')}
              </h2>
              <span className="text-xs text-[var(--text-muted)] tracking-wide">Scholarly Classification</span>
            </div>

            {/* Main Categories */}
            <div className="flex flex-col mb-4">
              <div className="text-[10px] font-bold text-[var(--text-muted)] tracking-wider mb-2">GENRES</div>
              <div className="flex flex-col gap-1">
                {/* Genres Item */}
                <button
                  onClick={() => handleCategorySelect('GENRES')}
                  className="w-full flex items-center justify-between py-2 px-3 transition-colors text-left btn-anim"
                  style={{
                    borderRadius: '0px',
                    background: activeCategory === 'GENRES' ? 'var(--bg-surface)' : 'transparent',
                    borderLeft: activeCategory === 'GENRES' ? '4px solid #8F000D' : '4px solid transparent',
                    color: activeCategory === 'GENRES' ? 'var(--brand-accent)' : 'var(--text-secondary)',
                    fontWeight: activeCategory === 'GENRES' ? 700 : 500,
                    fontSize: '13px',
                  }}
                >
                  <div className="flex items-center gap-2.5">
                    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                      <path d="M17 11h2a2 2 0 0 1 2 2v3a4 4 0 0 1-4 4h-2a4 4 0 0 1-4-4v-1" />
                      <path d="M16 14h.01M19 14h.01M16 17c.5-.5 1.5-.5 2 0" />
                      <path d="M5 6a4 4 0 0 1 4-4h2a4 4 0 0 1 4 4v3a4 4 0 0 1-4 4H9a4 4 0 0 1-4-4V6z" />
                      <path d="M8 5h.01M11 5h.01M8 8c.5.5 1.5.5 2 0" />
                    </svg>
                    <span>Genres</span>
                  </div>
                </button>

                {/* Keywords Item */}
                <button
                  onClick={() => handleCategorySelect('KEYWORDS')}
                  className="w-full flex items-center justify-between py-2 px-3 transition-colors text-left btn-anim"
                  style={{
                    borderRadius: '0px',
                    background: activeCategory === 'KEYWORDS' ? 'var(--bg-surface)' : 'transparent',
                    borderLeft: activeCategory === 'KEYWORDS' ? '4px solid #8F000D' : '4px solid transparent',
                    color: activeCategory === 'KEYWORDS' ? 'var(--brand-accent)' : 'var(--text-secondary)',
                    fontWeight: activeCategory === 'KEYWORDS' ? 700 : 500,
                    fontSize: '13px',
                  }}
                >
                  <div className="flex items-center gap-2.5">
                    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                      <circle cx="11" cy="11" r="8" />
                      <line x1="21" y1="21" x2="16.65" y2="16.65" />
                    </svg>
                    <span>Keywords</span>
                  </div>
                </button>

                {/* Themes Item */}
                <button
                  onClick={() => handleCategorySelect('THEMES')}
                  className="w-full flex items-center justify-between py-2 px-3 transition-colors text-left btn-anim"
                  style={{
                    borderRadius: '0px',
                    background: activeCategory === 'THEMES' ? 'var(--bg-surface)' : 'transparent',
                    borderLeft: activeCategory === 'THEMES' ? '4px solid #8F000D' : '4px solid transparent',
                    color: activeCategory === 'THEMES' ? 'var(--brand-accent)' : 'var(--text-secondary)',
                    fontWeight: activeCategory === 'THEMES' ? 700 : 500,
                    fontSize: '13px',
                  }}
                >
                  <div className="flex items-center gap-2.5">
                    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                      <path d="M12 3L7 11h10Z" />
                      <rect x="3" y="13" width="7" height="7" rx="1" />
                      <circle cx="17.5" cy="16.5" r="3.5" />
                    </svg>
                    <span>Themes</span>
                  </div>
                </button>

                {/* Locations Item */}
                <button
                  onClick={() => handleCategorySelect('LOCATIONS')}
                  className="w-full flex items-center justify-between py-2 px-3 transition-colors text-left btn-anim"
                  style={{
                    borderRadius: '0px',
                    background: activeCategory === 'LOCATIONS' ? 'var(--bg-surface)' : 'transparent',
                    borderLeft: activeCategory === 'LOCATIONS' ? '4px solid #8F000D' : '4px solid transparent',
                    color: activeCategory === 'LOCATIONS' ? 'var(--brand-accent)' : 'var(--text-secondary)',
                    fontWeight: activeCategory === 'LOCATIONS' ? 700 : 500,
                    fontSize: '13px',
                  }}
                >
                  <div className="flex items-center gap-2.5">
                    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                      <path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z" />
                      <circle cx="12" cy="10" r="3" />
                    </svg>
                    <span>Locations</span>
                  </div>
                </button>
              </div>
            </div>

            {/* Keywords Search Input (only shown if Keywords is active) */}
            {activeCategory === 'KEYWORDS' && (
              <div className="mb-4 pl-7 pr-2 py-1 border-l border-[var(--border-color)] ml-3">
                <input
                  type="text"
                  placeholder="Enter keywords..."
                  value={searchInput}
                  onChange={e => handleSearchChange(e.target.value)}
                  className="w-full text-xs p-1.5 border border-[var(--border-color)] outline-none focus:border-[#8F000D] text-[var(--text-primary)] placeholder-slate-400"
                  style={{ borderRadius: '0px' }}
                />
              </div>
            )}

            {/* Locations checkbox list (only shown if Locations is active) */}
            {activeCategory === 'LOCATIONS' && (
              <div className="mb-4 flex flex-col pl-7 pr-2 py-1 gap-1 border-l border-[var(--border-color)] ml-3">
                {locationOptions.length === 0 && <span className="text-xs text-[var(--text-muted)]">No locations recorded yet.</span>}
                {locationOptions.map(option => (
                  <FilterCheckbox
                    key={option.key}
                    option={option}
                    checked={selectedLocations.includes(option.key)}
                    onToggle={() => toggleLocation(option.key)}
                  />
                ))}
              </div>
            )}

            {/* ACTIVE GENRES Section (only shown if Genres is active) */}
            {activeCategory === 'GENRES' && (
              <div className="mb-4">
                <div className="text-[10px] font-bold text-[var(--text-muted)] tracking-wider mb-2">ACTIVE GENRES</div>
                <div className="flex flex-col gap-1.5 pl-1">
                  {genreOptions.map(option => (
                    <FilterCheckbox
                      key={option.key}
                      option={option}
                      checked={selectedGenres.includes(option.key)}
                      onToggle={() => toggleGenre(option.key)}
                    />
                  ))}
                </div>
              </div>
            )}

            {/* THEMES Section — every theme present in the archive (most frequent first),
                so every chip here returns real results. */}
            <div className="mb-5">
              <div className="text-[10px] font-bold text-[var(--text-muted)] tracking-wider mb-2">THEMES</div>
              <div className="flex flex-wrap gap-2">
                {themeOptions.map(option => {
                  const item = { key: option.key, label: `${option.label.toUpperCase()} (${option.count})` }
                  const isChecked = selectedThemes.includes(item.key)
                  return (
                    <button
                      key={item.key}
                      onClick={() => toggleTheme(item.key)}
                      className="text-[9px] font-bold py-1 px-2.5 tracking-wider transition-colors btn-anim"
                      style={{
                        borderRadius: '0px',
                        background: isChecked ? '#8F000D' : 'var(--bg-input)',
                        color: isChecked ? '#ffffff' : 'var(--text-secondary)',
                        border: 'none',
                        cursor: 'pointer'
                      }}
                    >
                      {item.label}
                    </button>
                  )
                })}
              </div>
            </div>

            {/* Apply Filters Button */}
            <button
              onClick={() => {
                setAppliedGenres(selectedGenres)
                setAppliedThemes(selectedThemes)
                setAppliedLocations(selectedLocations)
                setPage(1)
                syncStateToUrlAndStorage(selectedGenres, selectedThemes, selectedLocations, activeCategory, searchInput, 1)
              }}
              className="w-full text-center text-white py-2.5 font-bold text-xs transition-colors btn-anim"
              style={{
                background: '#8F000D',
                borderRadius: '0px',
                letterSpacing: '0.05em'
              }}
              onMouseEnter={e => e.currentTarget.style.background = '#B22222'}
              onMouseLeave={e => e.currentTarget.style.background = '#8F000D'}
            >
              {t('exp_apply_filters')}
            </button>
          </aside>

          {/* RIGHT MAIN CONTENT AREA */}
          <main className="flex-1 lg:h-full lg:overflow-y-auto pr-2">

            {/* Provenance Banner */}
            <div className="flex items-center gap-1.5 text-xs font-bold text-[#8F000D] mb-2">
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                <path d="M12 2l1.7 1.7 2.4.2.5 2.4 2.1 1.2-1 2.2 1.7 1.7-1.7 1.7 1 2.2-2.1 1.2-.5 2.4-2.4.2-1.7 1.7-1.7-1.7-2.4-.2-.5-2.4-2.1-1.2 1-2.2-1.7-1.7 1.7-1.7-1-2.2 2.1-1.2.5-2.4 2.4-.2z" />
                <polyline points="9 12 11 14 15 10" />
              </svg>
              <span>Provenance: Agusan Manobo, Mindanao</span>
            </div>

            {/* Main Page Headers */}
            <div className="border-b border-[var(--border-color)] pb-6 mb-8">
              <h1
                style={{
                  margin: 0,
                  fontSize: 'clamp(28px, 5vw, 44px)',
                  fontWeight: 700,
                  fontFamily: 'Cormorant Garamond, Georgia, serif',
                  lineHeight: 1.1,
                  color: 'var(--text-primary)'
                }}
              >
                {t('explorer_title')}
              </h1>
              <p className="text-xs text-[var(--text-muted)] mt-2 max-w-xl leading-relaxed" style={{ whiteSpace: 'pre-line' }}>
                Navigating the digital weave of Agusan Manobo oral literature. Currently{"\n"}displaying {filteredEntries.length} entries from the scholarly collection.
              </p>
            </div>

            {/* Search Input Bar */}
            <div className="mb-6 relative">
              <span className="absolute left-4 top-1/2 -translate-y-1/2 text-[var(--text-muted)]">
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5">
                  <circle cx="11" cy="11" r="8" />
                  <line x1="21" y1="21" x2="16.65" y2="16.65" />
                </svg>
              </span>
              <input
                type="text"
                value={searchInput}
                onChange={e => handleSearchChange(e.target.value)}
                placeholder={t('explorer_search_placeholder')}
                aria-label={t('explorer_search_placeholder')}
                className="w-full pl-12 pr-10 py-3 bg-[var(--bg-surface)] border border-[var(--border-color)] text-[var(--text-primary)] placeholder-slate-400 focus:outline-none focus:border-[#8F000D] input-anim shadow-sm"
                style={{
                  borderRadius: '0px',
                  fontSize: '14px',
                }}
              />
              {searchInput && (
                <button
                  type="button"
                  aria-label="Clear search"
                  onClick={() => handleSearchChange('')}
                  className="absolute right-4 top-1/2 -translate-y-1/2 text-[var(--text-muted)] hover:text-[var(--text-secondary)] transition-colors btn-anim anim-scale-in"
                  style={{ background: 'transparent', border: 'none', padding: 0, cursor: 'pointer' }}
                >
                  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                    <line x1="18" y1="6" x2="6" y2="18" />
                    <line x1="6" y1="6" x2="18" y2="18" />
                  </svg>
                </button>
              )}
            </div>

            {/* CARDS GRID */}
            <div key={page} className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6 mb-12">
              {paginatedEntries.map((entry, index) => {
                const isFeatured = index === 0 && page === 1
                const isFolkSong = entry.type === 'FOLK_SONG'
                const borderColor = isFolkSong ? '#f1b80d' : '#8F000D'

                if (isFeatured) {
                  // FEATURED 2-COLUMN HORIZONTAL CARD ("The Ascension of Agyu")
                  return (
                    <div
                      key={entry.id}
                      className="col-span-1 sm:col-span-2 bg-[var(--bg-surface)] flex flex-col sm:flex-row justify-between shadow-sm stagger-item card-hover"
                      style={{
                        borderTop: '4px solid #8F000D',
                        borderLeft: '1px solid #8F000D',
                        borderRight: '1px solid #8F000D',
                        borderBottom: '1px solid #8F000D',
                        borderRadius: '0px',
                      }}
                    >
                      {/* Left side details */}
                      <div className="p-6 flex-1 flex flex-col justify-between min-w-0">
                        <div>
                          {/* Badges */}
                          <div className="flex flex-wrap gap-2 mb-4">
                            <span className="text-[9px] font-bold bg-[#18181b] text-white px-2.5 py-1" style={{ borderRadius: '0px' }}>
                              {entry.genre} ({entry.type === 'FOLK_SONG' ? 'FOLK SONG' : 'ULAGING'})
                            </span>
                            {entry.themes.map(theme => (
                              <span key={theme} className="text-[9px] font-bold bg-[#fee2e2] text-[#8F000D] px-2.5 py-1" style={{ borderRadius: '0px' }}>
                                {theme}
                              </span>
                            ))}
                          </div>

                          {/* Title */}
                          <Link href={getEntryHref(entry.id)} prefetch={true} style={{ textDecoration: 'none', color: 'var(--text-primary)' }}>
                            <h3
                              style={{
                                margin: 0,
                                fontSize: '28px',
                                fontWeight: 700,
                                color: 'inherit',
                                fontFamily: 'Cormorant Garamond, Georgia, serif',
                                lineHeight: 1.15,
                                cursor: 'pointer'
                              }}
                              className="hover:text-[#8F000D] transition-colors"
                            >
                              {entry.title}
                            </h3>
                          </Link>

                          {/* Subtitle */}
                          {entry.manoboTitle && (
                            <p
                              style={{
                                fontFamily: 'Cormorant Garamond, Georgia, serif',
                                fontStyle: 'italic',
                                color: 'var(--brand-accent)',
                                fontSize: '16px',
                                margin: '4px 0 16px 0'
                              }}
                            >
                              {entry.manoboTitle}
                            </p>
                          )}

                          {/* Description */}
                          <p className="text-[var(--text-secondary)] text-xs leading-relaxed mb-6" style={{ whiteSpace: 'pre-line' }}>
                            {entry.content}
                          </p>

                        </div>

                        {/* Bottom Actions */}
                        <div className="flex items-center gap-6 mt-auto">
                          {entry.audioFile ? (
                            <button
                              onClick={(e) => handlePlayClick(e, entry)}
                              className="flex items-center gap-2 text-white font-bold text-xs py-2.5 px-4 transition-colors btn-anim"
                              style={{ background: '#8F000D', borderRadius: '0px' }}
                            >
                              <svg width="10" height="10" viewBox="0 0 24 24" fill="currentColor" stroke="none">
                                <path d="M8 5v14l11-7z" />
                              </svg>
                              <span>PLAY RECORDING</span>
                            </button>
                          ) : null}
                        </div>
                      </div>

                      {/* Right side: a line from the entry's own Manobo transcription,
                          in place of a generic stock "weave" photo that had no real
                          connection to this specific piece (or to Manobo culture at all). */}
                      <div
                        className="w-full sm:w-44 h-48 sm:h-auto flex-shrink-0 relative overflow-hidden border-t sm:border-t-0 sm:border-l border-[var(--border-color)]"
                        style={{ background: '#18181b', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '24px' }}
                      >
                        <span
                          aria-hidden="true"
                          style={{
                            position: 'absolute',
                            top: '-14px',
                            left: '14px',
                            fontSize: '80px',
                            fontFamily: 'Cormorant Garamond, Georgia, serif',
                            color: 'rgba(241, 184, 13, 0.14)',
                            lineHeight: 1,
                          }}
                        >
                          &ldquo;
                        </span>
                        <p
                          style={{
                            margin: 0,
                            position: 'relative',
                            zIndex: 1,
                            fontFamily: 'Cormorant Garamond, Georgia, serif',
                            fontStyle: 'italic',
                            color: '#f1b80d',
                            fontSize: '15px',
                            lineHeight: 1.55,
                            textAlign: 'center',
                          }}
                        >
                          {(() => {
                            const snippet = entry.transcription || entry.manoboTitle || entry.title
                            return snippet.length > 130 ? `${snippet.slice(0, 130).trim()}…` : snippet
                          })()}
                        </p>
                      </div>
                    </div>
                  )
                }

                // VERTICAL 1-COLUMN CARDS
                return (
                  <div
                    key={entry.id}
                    className="bg-[var(--bg-surface)] flex flex-col justify-between p-6 shadow-sm stagger-item card-hover"
                    style={{
                      borderTop: `4px solid ${borderColor}`,
                      borderLeft: `1px solid ${borderColor}`,
                      borderRight: `1px solid ${borderColor}`,
                      borderBottom: `1px solid ${borderColor}`,
                      borderRadius: '0px',
                    }}
                  >
                    <div>
                      {/* Badges */}
                      <div className="flex flex-wrap gap-2 mb-4">
                        <span className="text-[9px] font-bold bg-[#18181b] text-white px-2.5 py-1" style={{ borderRadius: '0px' }}>
                          {entry.type === 'FOLK_SONG' ? 'FOLK SONG' : entry.genre}
                        </span>
                        {entry.themes.slice(0, 1).map(theme => (
                          <span key={theme} className="text-[9px] font-bold bg-[#fee2e2] text-[#8F000D] px-2.5 py-1" style={{ borderRadius: '0px' }}>
                            {theme}
                          </span>
                        ))}
                      </div>

                      {/* Title */}
                      <Link href={getEntryHref(entry.id)} style={{ textDecoration: 'none', color: 'var(--text-primary)' }}>
                        <h3
                          style={{
                            margin: 0,
                            fontSize: '22px',
                            fontWeight: 700,
                            color: 'inherit',
                            fontFamily: 'Cormorant Garamond, Georgia, serif',
                            lineHeight: 1.2,
                            cursor: 'pointer'
                          }}
                          className="hover:text-[#8F000D] transition-colors"
                        >
                          {entry.title}
                        </h3>
                      </Link>

                      {/* Subtitle */}
                      {entry.manoboTitle && (
                        <p
                          style={{
                            fontFamily: 'Cormorant Garamond, Georgia, serif',
                            fontStyle: 'italic',
                            color: 'var(--brand-accent)',
                            fontSize: '14px',
                            margin: '4px 0 16px 0'
                          }}
                        >
                          {entry.manoboTitle}
                        </p>
                      )}

                      {/* Description */}
                      <p className="text-[var(--text-secondary)] text-xs leading-relaxed mb-6" style={{ whiteSpace: 'pre-line' }}>
                        {entry.content}
                      </p>

                    </div>

                    {/* Bottom Actions */}
                    <div className="flex items-center gap-4 mt-auto pt-4 border-t border-[var(--border-color)]">
                      {entry.audioFile ? (
                        <button
                          onClick={(e) => handlePlayClick(e, entry)}
                          className="flex items-center gap-1.5 font-bold text-xs transition-colors btn-anim"
                          style={{ background: 'transparent', border: 'none', color: 'var(--brand-accent)', padding: 0 }}
                        >
                          <svg width="12" height="12" viewBox="0 0 24 24" fill="currentColor" stroke="none">
                            <path d="M8 5v14l11-7z" />
                          </svg>
                          <span>PLAY RECORDING</span>
                        </button>
                      ) : null}
                    </div>
                  </div>
                )
              })}
            </div>

            {/* PAGINATION */}
            {totalPages > 1 && (
              <div className="flex justify-center items-center gap-2 flex-wrap">
                {/* Prev page button */}
                <button
                  type="button"
                  aria-label="Previous page"
                  onClick={() => handlePageChange(Math.max(1, page - 1))}
                  disabled={page === 1}
                  className="w-8 h-8 flex items-center justify-center border border-[var(--border-color)] text-[var(--text-secondary)] transition-colors disabled:opacity-50 btn-anim"
                  style={{ borderRadius: '0px', background: 'var(--bg-input)' }}
                >
                  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                    <polyline points="15 18 9 12 15 6" />
                  </svg>
                </button>

                {/* Page number buttons */}
                {Array.from({ length: totalPages }, (_, i) => i + 1).map(pageNum => {
                  const isCurrent = page === pageNum
                  return (
                    <button
                      key={pageNum}
                      onClick={() => handlePageChange(pageNum)}
                      className="h-8 flex items-center justify-center font-bold text-xs transition-colors px-3 btn-anim"
                      style={{
                        background: 'transparent',
                        border: 'none',
                        borderBottom: isCurrent ? '2px solid #8F000D' : '2px solid transparent',
                        color: isCurrent ? 'var(--brand-accent)' : 'var(--text-muted)',
                        borderRadius: '0px',
                      }}
                    >
                      {pageNum}
                    </button>
                  )
                })}

                {/* Next page button */}
                <button
                  type="button"
                  aria-label="Next page"
                  onClick={() => handlePageChange(Math.min(totalPages, page + 1))}
                  disabled={page === totalPages}
                  className="w-8 h-8 flex items-center justify-center border border-[var(--border-color)] text-[var(--text-secondary)] transition-colors disabled:opacity-50 btn-anim"
                  style={{ borderRadius: '0px', background: 'var(--bg-input)' }}
                >
                  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                    <polyline points="9 18 15 12 9 6" />
                  </svg>
                </button>
              </div>
            )}

          </main>
        </div>
      </div>
    </div>
  )
}
