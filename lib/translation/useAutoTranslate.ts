'use client'

// Debounced automatic translation through /api/translate (the same lexicon pipeline as the Translator page).
// - waits `delay` ms after the last change before sending one request;
// - aborts the previous request when the text changes, so an older answer can never replace a newer one;
// - returns nothing for empty text and keeps no state between different texts.

import { useEffect, useRef, useState } from 'react'
import type { TranslationLang, TranslationResult } from './types'

export interface AutoTranslateState {
  result: TranslationResult | null
  loading: boolean
  error: string | null
  /** the source text the current result belongs to */
  forText: string | null
}

export function useAutoTranslate(
  text: string,
  sourceLang: TranslationLang,
  targetLang: TranslationLang,
  { delay = 600, enabled = true }: { delay?: number; enabled?: boolean } = {}
): AutoTranslateState {
  const [state, setState] = useState<AutoTranslateState>({ result: null, loading: false, error: null, forText: null })
  const ctrl = useRef<AbortController | null>(null)

  useEffect(() => {
    const clean = text.trim()
    ctrl.current?.abort()
    if (!enabled || !clean) {
      setState({ result: null, loading: false, error: null, forText: null })
      return
    }
    setState(s => ({ ...s, loading: true, error: null }))
    const timer = setTimeout(async () => {
      const c = new AbortController()
      ctrl.current = c
      try {
        const res = await fetch('/api/translate', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ text: clean, sourceLang, targetLang }),
          signal: c.signal,
        })
        const data = await res.json()
        if (c.signal.aborted) return
        if (!res.ok || !data.result) throw new Error(data.error || 'Translation failed')
        setState({ result: data.result, loading: false, error: null, forText: clean })
      } catch (err: any) {
        if (c.signal.aborted || err?.name === 'AbortError') return
        setState({ result: null, loading: false, error: err?.message || 'Translation failed', forText: clean })
      }
    }, delay)
    return () => {
      clearTimeout(timer)
      ctrl.current?.abort()
    }
  }, [text, sourceLang, targetLang, delay, enabled])

  return state
}
