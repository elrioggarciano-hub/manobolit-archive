// Genre taxonomy for the user interface, read from the CategoryDefinition table (Admin → Dataset & Taxonomies).
// No genre is named in the code: dropdowns, labels and colors follow whatever genres the taxonomy holds,
// so a genre added by an administrator appears everywhere without a code change.

import { useEffect, useState } from 'react'

export interface GenreDef {
  code: string
  title: string
}

const PALETTE = [
  '#8b5cf6', '#3b82f6', '#10b981', '#f59e0b', '#ec4899', '#14b8a6',
  '#f97316', '#6366f1', '#dc2626', '#0ea5e9', '#84cc16', '#a855f7',
]

/** A stable color for a genre code, computed from the code itself (same color on every page). */
export function genreColor(code: string | null | undefined): string {
  if (!code) return PALETTE[7]
  let h = 0
  for (const ch of code.toUpperCase()) h = (h * 4 + ch.charCodeAt(0)) % 1000003
  return PALETTE[h % PALETTE.length]
}

/**
 * The genre color for TEXT: mixed with the theme's text color so it stays readable (WCAG AA) on both the
 * light and the dark theme. Use genreColor() for fills, borders and chart swatches.
 */
export function genreInk(code: string | null | undefined): string {
  return `color-mix(in srgb, ${genreColor(code)} 45%, var(--text-primary))`
}

/** "FOLK_SONG" → "Folk Song": used only when a code has no title in the taxonomy. */
export function prettyCode(code: string): string {
  return code.replace(/_/g, ' ').toLowerCase().replace(/\b\w/g, c => c.toUpperCase())
}

/** "Riddle (Tigmo)" → "Riddles", "Folk Song (Lyrical Tradition)" → "Folk Songs": for counts and chart legends. */
export function pluralTitle(title: string): string {
  const base = title.replace(/\s*\(.*$/, '').trim()
  if (!base) return title
  return /s$/i.test(base) ? base : base + 's'
}

let cache: Promise<GenreDef[]> | null = null

/** Approved genres of the taxonomy, in the order they were defined. Cached for the page session. */
export function fetchGenreTaxonomy(): Promise<GenreDef[]> {
  if (!cache) {
    cache = fetch('/api/ml/categories')
      .then(res => (res.ok ? res.json() : { categories: [] }))
      .then(data =>
        (data.categories || [])
          .filter((c: any) => c.type === 'GENRE' && !c.isDraft)
          .sort((a: any, b: any) => String(a.createdAt).localeCompare(String(b.createdAt)))
          .map((c: any) => ({ code: String(c.code).toUpperCase(), title: String(c.title) }))
      )
      .catch(() => {
        cache = null
        return []
      })
  }
  return cache
}

/**
 * Theme options for the admin entry form: the approved THEME codes of the taxonomy plus every theme of the
 * Andres (1985) rule base (Admin → Classification Rules), so the list grows when a rule or theme is added.
 * The rule base needs an administrator session; without it only the taxonomy themes are returned.
 */
export async function fetchThemeOptions(): Promise<GenreDef[]> {
  const [cats, rules] = await Promise.all([
    fetch('/api/ml/categories').then(r => (r.ok ? r.json() : { categories: [] })).catch(() => ({ categories: [] })),
    fetch('/api/ml/rules').then(r => (r.ok ? r.json() : { rules: [] })).catch(() => ({ rules: [] })),
  ])
  const out = new Map<string, string>()
  for (const c of (cats.categories || []).filter((c: any) => c.type === 'THEME' && !c.isDraft)) {
    out.set(String(c.code).toUpperCase(), String(c.title))
  }
  for (const r of (rules.rules || []).filter((r: any) => r.type === 'THEME' && r.value)) {
    const code = String(r.value).toUpperCase()
    if (!out.has(code)) out.set(code, prettyCode(code))
  }
  return Array.from(out, ([code, title]) => ({ code, title })).sort((a, b) => a.title.localeCompare(b.title))
}

/** React hook: the taxonomy genres plus a title lookup that falls back to a readable form of the code. */
export function useGenreTaxonomy() {
  const [genres, setGenres] = useState<GenreDef[]>([])
  const [loaded, setLoaded] = useState(false)
  useEffect(() => {
    let alive = true
    fetchGenreTaxonomy().then(g => {
      if (!alive) return
      setGenres(g)
      setLoaded(true)
    })
    return () => {
      alive = false
    }
  }, [])
  const titleOf = (code: string | null | undefined): string => {
    if (!code) return 'None'
    return genres.find(g => g.code === code.toUpperCase())?.title || prettyCode(code)
  }
  return { genres, loaded, titleOf }
}
