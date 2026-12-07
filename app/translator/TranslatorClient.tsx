'use client'

import { useState, useMemo, useEffect, useCallback, useRef } from 'react'
import { useLanguage } from '@/lib/context/LanguageContext'
import { translateText } from '@/lib/translation/fallback'
import type { TranslationLang, TranslationResult } from '@/lib/translation/types'
import { EMPTY_LEXICON, type Lexicon, type LexiconWord, type ParallelPhrase } from '@/lib/translation/lexicon'

const LANG_LABELS: Record<TranslationLang, string> = {
  msm: 'Agusan Manobo',
  en: 'English',
  ceb: 'Bisaya (Cebuano)',
}

const LANG_FIELD: Record<TranslationLang, 'english' | 'manobo' | 'bisaya'> = {
  en: 'english',
  msm: 'manobo',
  ceb: 'bisaya',
}


export default function TranslatorClient() {
  const { t } = useLanguage()
  const [sourceLang, setSourceLang] = useState<TranslationLang>('msm')
  const [targetLang, setTargetLang] = useState<TranslationLang>('en')
  const [inputText, setInputText] = useState('')
  const [isTranslating, setIsTranslating] = useState(false)
  const [liveResult, setLiveResult] = useState<TranslationResult | null>(null)
  const [datasetCount, setDatasetCount] = useState<number>(127)
  // Words and phrases come from the database (LexiconEntry) via /api/lexicon — none are written in this file.
  const [lexicon, setLexicon] = useState<Lexicon>(EMPTY_LEXICON)
  const lexiconRef = useRef<Lexicon>(EMPTY_LEXICON)

  useEffect(() => {
    fetch('/api/lexicon')
      .then((res) => (res.ok ? res.json() : null))
      .then((data: Lexicon | null) => {
        if (data?.words) {
          lexiconRef.current = data
          setLexicon(data)
        }
      })
      .catch(() => { })
  }, [])

  // Fetch live dataset statistics from the dynamic API
  useEffect(() => {
    fetch('/api/translate/dataset')
      .then((res) => res.json())
      .then((data) => {
        if (data?.summary?.totalPairs) {
          setDatasetCount(data.summary.totalPairs)
        }
      })
      .catch(() => { })
  }, [])

  // Dynamic Translation Caller (queries Supabase / Colab API)
  const performTranslation = useCallback(
    async (text: string, src: TranslationLang, tgt: TranslationLang) => {
      const clean = text.trim()
      if (!clean) {
        setLiveResult(null)
        return
      }

      setIsTranslating(true)
      try {
        const res = await fetch('/api/translate', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ text: clean, sourceLang: src, targetLang: tgt }),
        })
        if (res.ok) {
          const data = await res.json()
          if (data.result) {
            setLiveResult(data.result)
            return
          }
        }
      } catch (err) {
        console.warn('Live translation fetch failed, using local fallback:', err)
      } finally {
        setIsTranslating(false)
      }

      // Fallback
      setLiveResult(translateText(clean, src, tgt, lexiconRef.current))
    },
    []
  )

  // Debounced auto-translate on typing
  useEffect(() => {
    if (!inputText.trim()) {
      setLiveResult(null)
      return
    }

    const timer = setTimeout(() => {
      performTranslation(inputText, sourceLang, targetLang)
    }, 400)

    return () => clearTimeout(timer)
  }, [inputText, sourceLang, targetLang, performTranslation])

  const changeSourceLang = (lang: TranslationLang) => {
    setSourceLang(lang)
    setInputText('')
    setLiveResult(null)
  }

  const swapLanguages = () => {
    setSourceLang(targetLang)
    setTargetLang(sourceLang)
    setInputText('')
    setLiveResult(null)
  }

  const langOptions: TranslationLang[] = ['msm', 'en', 'ceb']

  const lexiconByEnglish = useMemo(() => {
    const map = new Map<string, LexiconWord>()
    for (const entry of lexicon.words) map.set(entry.english, entry)
    return map
  }, [lexicon])

  // Vocabulary groups as stored in the lexicon (group label per word, display order from the data)
  const vocabGroups = useMemo(
    () =>
      lexicon.groupOrder.map((label) => ({
        label,
        words: Array.from(new Set(lexicon.words.filter((w) => w.group === label).map((w) => w.english))),
      })),
    [lexicon]
  )

  const pickWord = (englishKey: string) => {
    const entry = lexiconByEnglish.get(englishKey)
    if (!entry) return
    const word = entry[LANG_FIELD[sourceLang]]
    setInputText(word)
    performTranslation(word, sourceLang, targetLang)
  }

  const pickPhrase = (phrase: ParallelPhrase) => {
    const text = phrase[LANG_FIELD[sourceLang]]
    setInputText(text)
    performTranslation(text, sourceLang, targetLang)
  }

  const clearInput = () => {
    setInputText('')
    setLiveResult(null)
  }

  return (
    <div
      className="w-full bg-[var(--bg-main)] text-[var(--text-primary)]"
      style={{ minHeight: '100vh', fontFamily: 'Inter, sans-serif' }}
    >
      <div className="w-full px-6 md:px-8 py-8">
        {/* Header */}
        <div style={{ marginBottom: '24px' }}>
          <div
            style={{
              fontSize: '11px',
              fontWeight: 700,
              color: 'var(--brand-accent)',
              letterSpacing: '0.1em',
              textTransform: 'uppercase',
              marginBottom: '8px',
            }}
          >
            Dictionary &amp; Corpus-Driven Translation
          </div>

          <h1
            style={{
              margin: '0 0 12px 0',
              fontSize: 'clamp(28px, 5vw, 44px)',
              fontWeight: 700,
              fontFamily: 'Cormorant Garamond, Georgia, serif',
              lineHeight: 1.1,
              color: 'var(--text-primary)',
            }}
          >
            {t('translator_title')}
          </h1>

          <p
            style={{
              fontSize: '14px',
              color: 'var(--text-secondary)',
              lineHeight: 1.6,
              margin: '0',
              maxWidth: '820px',
            }}
          >
            {t('translator_subtitle')}
          </p>
        </div>

        {/* Translator Engine Panel */}
        <section
          className="p-4 sm:p-8"
          style={{
            background: '#18181b',
            color: '#e2e8f0',
            borderRadius: '6px',
            boxShadow: '0 10px 25px -5px rgba(0, 0, 0, 0.4)',
            maxWidth: '900px',
            border: '1px solid #27272a',
          }}
        >
          {/* Language selector row */}
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '16px',
              flexWrap: 'wrap',
              marginBottom: '24px',
            }}
          >
            <div style={{ flex: '1 1 220px' }}>
              <label
                style={{
                  fontSize: '10.5px',
                  fontWeight: 800,
                  color: '#a1a1aa',
                  letterSpacing: '0.05em',
                  display: 'block',
                  marginBottom: '6px',
                }}
              >
                {t('translator_source_label')}
              </label>
              <select
                aria-label={t('translator_source_label')}
                value={sourceLang}
                onChange={(e) => changeSourceLang(e.target.value as TranslationLang)}
                className="input-anim"
                style={{
                  width: '100%',
                  background: '#09090b',
                  border: '1px solid #27272a',
                  color: '#e2e8f0',
                  fontSize: '13px',
                  padding: '10px 12px',
                  outline: 'none',
                  borderRadius: '4px',
                  fontFamily: 'Inter, sans-serif',
                  cursor: 'pointer',
                }}
              >
                {langOptions.map((lang) => (
                  <option key={lang} value={lang}>
                    {LANG_LABELS[lang]}
                  </option>
                ))}
              </select>
            </div>

            <button
              onClick={swapLanguages}
              className="btn-anim my-2 sm:mt-[18px] self-center"
              aria-label={t('translator_swap')}
              title={t('translator_swap')}
              style={{
                width: '38px',
                height: '38px',
                borderRadius: '50%',
                background: '#27272a',
                border: '1px solid #3f3f46',
                color: '#f1b80d',
                cursor: 'pointer',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                flexShrink: 0,
              }}
            >
              <svg
                width="16"
                height="16"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2.5"
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                <polyline points="17 1 21 5 17 9" />
                <path d="M3 11V9a4 4 0 0 1 4-4h14" />
                <polyline points="7 23 3 19 7 15" />
                <path d="M21 13v2a4 4 0 0 1-4 4H3" />
              </svg>
            </button>

            <div style={{ flex: '1 1 220px' }}>
              <label
                style={{
                  fontSize: '10.5px',
                  fontWeight: 800,
                  color: '#a1a1aa',
                  letterSpacing: '0.05em',
                  display: 'block',
                  marginBottom: '6px',
                }}
              >
                {t('translator_target_label')}
              </label>
              <select
                aria-label={t('translator_target_label')}
                value={targetLang}
                onChange={(e) => {
                  setTargetLang(e.target.value as TranslationLang)
                  if (inputText.trim()) {
                    performTranslation(inputText, sourceLang, e.target.value as TranslationLang)
                  }
                }}
                className="input-anim"
                style={{
                  width: '100%',
                  background: '#09090b',
                  border: '1px solid #27272a',
                  color: '#e2e8f0',
                  fontSize: '13px',
                  padding: '10px 12px',
                  outline: 'none',
                  borderRadius: '4px',
                  fontFamily: 'Inter, sans-serif',
                  cursor: 'pointer',
                }}
              >
                {langOptions.map((lang) => (
                  <option key={lang} value={lang}>
                    {LANG_LABELS[lang]}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Input text — Free typing enabled */}
          <div style={{ marginBottom: '20px' }}>
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                marginBottom: '6px',
              }}
            >
              <label
                style={{
                  fontSize: '10.5px',
                  fontWeight: 800,
                  color: '#a1a1aa',
                  letterSpacing: '0.05em',
                }}
              >
                {LANG_LABELS[sourceLang].toUpperCase()} INPUT (FREE TYPING ENABLED)
              </label>
              {inputText && (
                <button
                  onClick={clearInput}
                  className="btn-anim"
                  style={{
                    background: 'none',
                    border: 'none',
                    color: '#a1a1aa',
                    fontSize: '10.5px',
                    fontWeight: 800,
                    letterSpacing: '0.05em',
                    cursor: 'pointer',
                    padding: 0,
                  }}
                >
                  {t('translator_clear')} ✕
                </button>
              )}
            </div>
            <textarea
              aria-label={`Text to translate (${LANG_LABELS[sourceLang]})`}
              value={inputText}
              onChange={(e) => setInputText(e.target.value)}
              placeholder={`Type any ${LANG_LABELS[sourceLang]} sentence, word, or select from the vocabulary below...`}
              className="input-anim"
              style={{
                width: '100%',
                minHeight: '90px',
                background: '#09090b',
                border: '1px solid #27272a',
                color: '#e2e8f0',
                fontSize: '14px',
                padding: '12px 14px',
                outline: 'none',
                borderRadius: '4px',
                fontFamily: 'Inter, sans-serif',
                resize: 'vertical',
              }}
            />
          </div>

          {/* Result Box */}
          <div>
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                marginBottom: '6px',
                flexWrap: 'wrap',
                gap: '8px',
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <label
                  style={{
                    fontSize: '10.5px',
                    fontWeight: 800,
                    color: '#a1a1aa',
                    letterSpacing: '0.05em',
                  }}
                >
                  {LANG_LABELS[targetLang].toUpperCase()} TRANSLATION
                </label>
                {liveResult && (
                  <span
                    style={{
                      fontSize: '10.5px',
                      fontWeight: 700,
                      padding: '2px 6px',
                      borderRadius: '3px',
                      background:
                        liveResult.engineType === 'COLAB_NEURAL_NMT'
                          ? 'rgba(241,184,13,0.18)'
                          : liveResult.engineType === 'DATABASE_DYNAMIC'
                            ? 'rgba(34,197,94,0.18)'
                            : 'rgba(113,113,122,0.18)',
                      color:
                        liveResult.engineType === 'COLAB_NEURAL_NMT'
                          ? '#f1b80d'
                          : liveResult.engineType === 'DATABASE_DYNAMIC'
                            ? '#4ade80'
                            : '#a1a1aa',
                      border: '1px solid currentColor',
                    }}
                    title={liveResult.corpusSource}
                  >
                    {liveResult.engineType === 'COLAB_NEURAL_NMT'
                      ? '⚡ NLLB-200 (FINE-TUNED)'
                      : liveResult.engineType === 'DATABASE_DYNAMIC'
                        ? '🟢 VERIFIED CORPUS'
                        : 'CORPUS FALLBACK'}
                  </span>
                )}
              </div>

              {liveResult && (
                <span
                  style={{
                    fontSize: '10.5px',
                    fontWeight: 700,
                    color: '#f1b80d',
                    letterSpacing: '0.04em',
                  }}
                >
                  {isTranslating
                    ? 'TRANSLATING...'
                    : liveResult.engineType === 'COLAB_NEURAL_NMT'
                      ? `${Math.round(liveResult.confidence * 100)}% CONFIDENCE`
                      : liveResult.coverage
                        ? `${liveResult.coverage.translatedWords}/${liveResult.coverage.totalWords} WORDS TRANSLATED (${Math.round(liveResult.coverage.coverage * 100)}%)`
                        : `${Math.round(liveResult.confidence * 100)}% WORDS FOUND`}
                </span>
              )}
            </div>

            <div
              style={{
                background: '#121214',
                border: '1px solid #27272a',
                borderRadius: '4px',
                padding: '16px',
                minHeight: '65px',
                fontSize: '15px',
                color: '#ffffff',
                fontFamily: 'Cormorant Garamond, Georgia, serif',
                lineHeight: 1.5,
              }}
            >
              {inputText.trim() ? (
                liveResult ? (
                  liveResult.translatedText || (
                    <span
                      style={{
                        color: '#a1a1aa',
                        fontStyle: 'italic',
                        fontFamily: 'Inter, sans-serif',
                        fontSize: '13px',
                      }}
                    >
                      No translation match found.
                    </span>
                  )
                ) : (
                  <span
                    style={{
                      color: '#a1a1aa',
                      fontStyle: 'italic',
                      fontFamily: 'Inter, sans-serif',
                      fontSize: '13px',
                    }}
                  >
                    Translating...
                  </span>
                )
              ) : (
                <span
                  style={{
                    color: '#a1a1aa',
                    fontStyle: 'italic',
                    fontFamily: 'Inter, sans-serif',
                    fontSize: '13px',
                  }}
                >
                  Type text above or click any word/phrase below to see its translation.
                </span>
              )}
            </div>

            {liveResult?.coverage && liveResult.coverage.totalWords > 0 && !isTranslating && (
              <div
                style={{ marginTop: '12px', background: '#1a1a1f', border: '1px solid #27272a', borderRadius: '4px', padding: '10px 12px', fontFamily: 'Inter, sans-serif' }}
                aria-label="Translation coverage"
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                  <span
                    style={{
                      fontSize: '10px',
                      fontWeight: 800,
                      letterSpacing: '0.05em',
                      color: { VERIFIED_PHRASE: '#4ade80', HIGH_COVERAGE: '#86efac', PARTIAL: '#facc15', LOW: '#fb923c', NONE: '#a1a1aa' }[liveResult.coverage.quality.level],
                    }}
                  >
                    {liveResult.coverage.quality.label.toUpperCase()}
                  </span>
                  <span style={{ fontSize: '10.5px', color: '#a1a1aa' }}>
                    {[
                      liveResult.coverage.phraseWords ? `${liveResult.coverage.phraseWords} in verified phrases` : '',
                      liveResult.coverage.lexiconWords ? `${liveResult.coverage.lexiconWords} from the lexicon` : '',
                      liveResult.coverage.morphologyWords ? `${liveResult.coverage.morphologyWords} via affix + root` : '',
                      liveResult.coverage.untranslatedWords ? `${liveResult.coverage.untranslatedWords} not found` : '',
                    ].filter(Boolean).join(' · ')}
                  </span>
                </div>
                <div style={{ fontSize: '10.5px', color: '#a1a1aa', marginTop: '6px', lineHeight: 1.45 }}>{liveResult.coverage.quality.note}</div>
                {liveResult.coverage.untranslatedList.length > 0 && (
                  <div style={{ marginTop: '8px', display: 'flex', flexWrap: 'wrap', gap: '4px', alignItems: 'center' }}>
                    <span style={{ fontSize: '10px', fontWeight: 700, color: '#a1a1aa', marginRight: '4px' }}>NOT IN THE LEXICON:</span>
                    {liveResult.coverage.untranslatedList.map(u => (
                      <span key={u.normalized} style={{ fontSize: '11px', padding: '2px 6px', borderRadius: '3px', background: '#2a1f1f', color: '#fca5a5' }}>
                        {u.word}{u.count > 1 ? ` ×${u.count}` : ''}
                      </span>
                    ))}
                  </div>
                )}
                {liveResult.coverage.learnedSuggestionWords > 0 && (
                  <div style={{ fontSize: '10.5px', color: '#c084fc', marginTop: '6px' }}>
                    {liveResult.coverage.learnedSuggestionWords} word(s) filled with unverified learned suggestions (not counted as translated).
                  </div>
                )}
              </div>
            )}

            {liveResult && liveResult.matchedPhrases.length > 0 && (
              <div style={{ marginTop: '14px' }}>
                <div
                  style={{
                    fontSize: '10.5px',
                    fontWeight: 800,
                    color: '#a1a1aa',
                    letterSpacing: '0.05em',
                    marginBottom: '8px',
                  }}
                >
                  MATCHED CORRESPONDENCES
                </div>
                <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                  {liveResult.matchedPhrases.map((m, i) => (
                    <div
                      key={i}
                      style={{
                        background: '#1e1e24',
                        padding: '8px 12px',
                        borderRadius: '4px',
                        fontSize: '11.5px',
                        display: 'flex',
                        justifyContent: 'space-between',
                        gap: '10px',
                      }}
                    >
                      <span style={{ color: '#a1a1aa' }}>
                        &ldquo;{m.original}&rdquo; &rarr; &ldquo;{m.translated}&rdquo;
                      </span>
                      {m.verseRef && (
                        <span
                          style={{
                            color: m.sourceCorpus === 'SIL_WEBONARY' ? '#facc15' : m.sourceCorpus === 'LEARNED_ALIGNMENT' ? '#c084fc' : 'var(--brand-accent)',
                            fontStyle: 'italic',
                            fontWeight: 600,
                            flexShrink: 0,
                            display: 'flex',
                            alignItems: 'center',
                            gap: '4px',
                            fontSize: '10px',
                          }}
                        >
                          <span>{m.sourceCorpus === 'SIL_WEBONARY' ? '📚' : m.sourceCorpus === 'LEARNED_ALIGNMENT' ? '🧠' : '📖'}</span>
                          <span>{m.verseRef}</span>
                        </span>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* SIL Webonary Word Validation Panel */}
            {liveResult?.webonaryValidation && liveResult.webonaryValidation.validatedWords.length > 0 && (
              <div
                style={{
                  marginTop: '16px',
                  padding: '14px',
                  background: '#141416',
                  border: '1px solid #27272a',
                  borderRadius: '6px',
                }}
              >
                <div
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    flexWrap: 'wrap',
                    gap: '8px',
                    marginBottom: '10px',
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                    <span style={{ fontSize: '14px' }}>📖</span>
                    <span style={{ fontSize: '10px', fontWeight: 800, color: '#f1b80d', letterSpacing: '0.06em' }}>
                      SIL WEBONARY LEXICAL VALIDATION
                    </span>
                  </div>
                  <span
                    style={{
                      fontSize: '10.5px',
                      fontWeight: 700,
                      padding: '2px 8px',
                      borderRadius: '12px',
                      background:
                        liveResult.webonaryValidation.verificationRate >= 0.7
                          ? 'rgba(34, 197, 94, 0.18)'
                          : 'rgba(234, 179, 8, 0.18)',
                      color:
                        liveResult.webonaryValidation.verificationRate >= 0.7
                          ? '#4ade80'
                          : '#facc15',
                      border: '1px solid currentColor',
                    }}
                  >
                    {liveResult.webonaryValidation.verifiedTokens} / {liveResult.webonaryValidation.totalTokens} Words Verified ({Math.round(liveResult.webonaryValidation.verificationRate * 100)}%)
                  </span>
                </div>

                <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px', marginBottom: '10px' }}>
                  {liveResult.webonaryValidation.validatedWords.map((vw, idx) => {
                    const isVerified = vw.status === 'VERIFIED_SIL'
                    const isAffixed = vw.status === 'AFFIXED_SIL_ROOT'
                    const isVariant = vw.status === 'DIALECT_VARIANT'
                    const isBible = vw.status === 'ATTESTED_BIBLE'

                    const badgeBg = isVerified
                      ? 'rgba(34, 197, 94, 0.12)'
                      : isAffixed
                        ? 'rgba(14, 165, 233, 0.12)'
                        : isVariant
                          ? 'rgba(245, 158, 11, 0.12)'
                          : isBible
                            ? 'rgba(168, 85, 247, 0.12)'
                            : 'rgba(113, 113, 122, 0.12)'

                    const badgeColor = isVerified
                      ? '#4ade80'
                      : isAffixed
                        ? '#38bdf8'
                        : isVariant
                          ? '#fbbf24'
                          : isBible
                            ? '#c084fc'
                            : '#a1a1aa'

                    const borderCol = isVerified
                      ? 'rgba(34, 197, 94, 0.3)'
                      : isAffixed
                        ? 'rgba(14, 165, 233, 0.3)'
                        : isVariant
                          ? 'rgba(245, 158, 11, 0.3)'
                          : isBible
                            ? 'rgba(168, 85, 247, 0.3)'
                            : 'rgba(113, 113, 122, 0.25)'

                    const tagLabel = isVerified
                      ? (vw.partOfSpeech || 'Verified')
                      : isAffixed
                        ? `Affixed Root: ${vw.rootWord || ''}`
                        : isVariant
                          ? `Variant: ${vw.rootWord || ''}`
                          : isBible
                            ? `Bible: ${vw.notes?.replace(/^e\.g\. /, '') || 'attested'}`
                            : 'Unregistered'

                    return (
                      <div
                        key={idx}
                        title={vw.notes || vw.definition || vw.source}
                        style={{
                          background: badgeBg,
                          color: badgeColor,
                          border: `1px solid ${borderCol}`,
                          borderRadius: '4px',
                          padding: '5px 8px',
                          fontSize: '11px',
                          display: 'flex',
                          alignItems: 'center',
                          gap: '6px',
                        }}
                      >
                        <span style={{ fontWeight: 700, color: '#ffffff' }}>{vw.word}</span>
                        <span
                          style={{
                            fontSize: '10.5px',
                            fontWeight: 600,
                            padding: '1px 4px',
                            borderRadius: '2px',
                            background: 'rgba(0,0,0,0.3)',
                          }}
                        >
                          {tagLabel}
                        </span>
                        {vw.definition && (
                          <span style={{ fontSize: '10px', color: '#d4d4d8', opacity: 0.85 }}>
                            &ldquo;{vw.definition.split(';')[0]}&rdquo;
                          </span>
                        )}
                      </div>
                    )
                  })}
                </div>

                <div
                  style={{
                    fontSize: '10.5px',
                    color: '#a1a1aa',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    flexWrap: 'wrap',
                    gap: '6px',
                    borderTop: '1px solid #1f1f23',
                    paddingTop: '8px',
                  }}
                >
                  <span>
                    Authority: <strong>{liveResult.webonaryValidation.lexicalAuthority}</strong>
                  </span>
                  <span>
                    {liveResult.webonaryValidation.summaryNote}
                  </span>
                </div>
                {liveResult.webonaryValidation.lexicalAuthority.includes('Bible') && (
                  <div style={{ fontSize: '10.5px', color: '#a1a1aa', marginTop: '6px' }}>
                    Bible attestation: Kasuyatan to Diyus — The New Testament in Agusan Manobo © 1999 Wycliffe Bible Translators, Inc.
                    (CC BY-NC-ND 4.0, via eBible.org).
                  </div>
                )}
              </div>
            )}

            {liveResult && (
              <div
                style={{
                  marginTop: '12px',
                  padding: '10px 14px',
                  background: '#121214',
                  border: '1px solid #27272a',
                  borderRadius: '6px',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  flexWrap: 'wrap',
                  gap: '8px',
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                  <span style={{ fontSize: '10.5px', fontWeight: 800, color: '#a1a1aa', letterSpacing: '0.04em' }}>
                    DUAL VALIDATING CORPUS:
                  </span>
                  <span
                    style={{
                      fontSize: '10px',
                      background: 'rgba(59, 130, 246, 0.15)',
                      color: '#60a5fa',
                      border: '1px solid rgba(59, 130, 246, 0.3)',
                      padding: '2px 8px',
                      borderRadius: '4px',
                      fontWeight: 700,
                    }}
                  >
                    📖 Archive Lexicon ({liveResult.bibleWordsCount ?? 0} words)
                  </span>
                  <span
                    style={{
                      fontSize: '10px',
                      background: 'rgba(234, 179, 8, 0.15)',
                      color: '#facc15',
                      border: '1px solid rgba(234, 179, 8, 0.3)',
                      padding: '2px 8px',
                      borderRadius: '4px',
                      fontWeight: 700,
                    }}
                  >
                    📚 SIL Webonary Dictionary ({liveResult.webonaryWordsCount ?? 0} supplemented)
                  </span>
                  {(liveResult.learnedWordsCount ?? 0) > 0 && (
                    <span
                      title="Word translations learned automatically (IBM Model 1) from verified archive texts — not yet verified by a reviewer"
                      style={{
                        fontSize: '10px',
                        background: 'rgba(168, 85, 247, 0.15)',
                        color: '#c084fc',
                        border: '1px solid rgba(168, 85, 247, 0.3)',
                        padding: '2px 8px',
                        borderRadius: '4px',
                        fontWeight: 700,
                      }}
                    >
                      🧠 Learned from archive ({liveResult.learnedWordsCount} words, unverified)
                    </span>
                  )}
                </div>
              </div>
            )}
          </div>
        </section>

        {/* Quick Pick Word & Phrase Reference */}
        <section style={{ maxWidth: '900px', marginTop: '32px' }}>
          <h2
            style={{
              margin: '0 0 6px 0',
              fontSize: '22px',
              fontWeight: 700,
              fontFamily: 'Cormorant Garamond, Georgia, serif',
              color: 'var(--text-primary)',
            }}
          >
            {t('translator_lexicon_title')}
          </h2>
          <p
            style={{
              margin: '0 0 20px 0',
              fontSize: '13px',
              color: 'var(--text-secondary)',
              lineHeight: 1.6,
            }}
          >
            {t('translator_lexicon_desc')}
          </p>

          <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
            <div>
              <div
                style={{
                  fontSize: '10px',
                  fontWeight: 800,
                  color: 'var(--text-muted)',
                  letterSpacing: '0.08em',
                  marginBottom: '8px',
                }}
              >
                PARALLEL LITERATURE PHRASES
              </div>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px' }}>
                {lexicon.phrases.map((phrase, i) => {
                  const text = phrase[LANG_FIELD[sourceLang]]
                  const isActive = inputText.trim().toLowerCase() === text.toLowerCase()
                  return (
                    <button
                      key={i}
                      onClick={() => pickPhrase(phrase)}
                      className="btn-anim"
                      title={phrase.verseRef}
                      style={{
                        background: isActive ? '#8F000D' : 'var(--bg-surface)',
                        color: isActive ? '#ffffff' : 'var(--text-primary)',
                        border: `1px solid ${isActive ? '#8F000D' : 'var(--border-color)'}`,
                        borderRadius: '4px',
                        padding: '6px 12px',
                        fontSize: '12.5px',
                        fontWeight: 600,
                        cursor: 'pointer',
                        fontFamily: 'Inter, sans-serif',
                      }}
                    >
                      {text}
                    </button>
                  )
                })}
              </div>
            </div>

            {vocabGroups.map((group) => (
              <div key={group.label}>
                <div
                  style={{
                    fontSize: '10px',
                    fontWeight: 800,
                    color: 'var(--text-muted)',
                    letterSpacing: '0.08em',
                    marginBottom: '8px',
                  }}
                >
                  {group.label.toUpperCase()}
                </div>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px' }}>
                  {group.words.map((w) => {
                    const entry = lexiconByEnglish.get(w)
                    if (!entry) return null
                    const isActive =
                      inputText.trim().toLowerCase() === entry[LANG_FIELD[sourceLang]].toLowerCase()
                    return (
                      <button
                        key={w}
                        onClick={() => pickWord(w)}
                        className="btn-anim"
                        style={{
                          background: isActive ? '#8F000D' : 'var(--bg-surface)',
                          color: isActive ? '#ffffff' : 'var(--text-primary)',
                          border: `1px solid ${isActive ? '#8F000D' : 'var(--border-color)'}`,
                          borderRadius: '4px',
                          padding: '6px 12px',
                          fontSize: '12.5px',
                          fontWeight: 600,
                          cursor: 'pointer',
                          fontFamily: 'Inter, sans-serif',
                        }}
                      >
                        {entry[LANG_FIELD[sourceLang]]}
                      </button>
                    )
                  })}
                </div>
              </div>
            ))}
          </div>
        </section>
      </div>
    </div>
  )
}
