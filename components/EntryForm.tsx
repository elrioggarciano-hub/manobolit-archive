'use client'

import { useState, useEffect } from 'react'
import { useRouter } from 'next/navigation'
import ClassificationViewer from '@/components/ClassificationViewer'
import { useToast } from '@/lib/context/ToastContext'
import { requestAutoRetrain } from '@/lib/classification/autoRetrainClient'
import { supabase } from '@/lib/supabase/client'
import { useGenreTaxonomy, fetchThemeOptions, prettyCode, GenreDef } from '@/lib/genreTaxonomy'
import TranslationSuggestion from '@/components/TranslationSuggestion'
import TranscriptionPlayer from '@/components/TranscriptionPlayer'
import { TRANSCRIPTION_SOURCE_LABEL } from '@/lib/transcription/provenance'
import { useAutoTranslate } from '@/lib/translation/useAutoTranslate'

const AUDIO_BUCKET = 'audio'
const ALLOWED_AUDIO_TYPES = ['audio/mpeg', 'audio/mp3', 'audio/wav', 'audio/x-wav', 'audio/ogg', 'audio/mp4', 'audio/x-m4a', 'audio/aac']

// Genre and theme options come from the database (lib/genreTaxonomy): no genre or theme is listed here.
const PROVINCES = ['Agusan del Norte', 'Agusan del Sur', 'Surigao del Norte', 'Surigao del Sur', 'Davao de Oro']

interface FormData {
  title: string; manoboTitle: string; englishTitle: string
  type: string; content: string; transcription: string; translation: string
  bisayaTranslation: string
  audioFile: string; audioDuration: string; source: string; yearCollected: string
  narrator: string; singer: string; communityLocation: string; province: string
  municipality: string; barangay: string; genre: string
  themes: string[]; culturalElements: string
  isPinned: boolean
  sourceOrder: string
  // transcription provenance ('' = not recorded)
  transcriptionSource: string; transcribedBy: string; transcribedAt: string; transcriptionNotes: string
}

const EMPTY: FormData = {
  title: '', manoboTitle: '', englishTitle: '', type: 'ORAL_LITERATURE',
  content: '', transcription: '', translation: '', bisayaTranslation: '', audioFile: '',
  audioDuration: '', source: '', yearCollected: '', narrator: '', singer: '',
  communityLocation: '', province: 'Agusan del Sur', municipality: '', barangay: '',
  genre: '', themes: [], culturalElements: '', isPinned: false, sourceOrder: '',
  transcriptionSource: '', transcribedBy: '', transcribedAt: '', transcriptionNotes: '',
}

interface Props {
  initialData?: Partial<FormData> & { id?: string }
  mode: 'create' | 'edit'
}

export default function EntryForm({ initialData, mode }: Props) {
  const router = useRouter()
  const { showToast } = useToast()
  const [form, setForm] = useState<FormData>({ ...EMPTY, ...initialData })
  const [saving, setSaving] = useState(false)
  const [classifying, setClassifying] = useState(false)
  const [translatingField, setTranslatingField] = useState<string | null>(null)
  const [translationNotice, setTranslationNotice] = useState<string | null>(null)
  const [classResult, setClassResult] = useState<any>(null)
  const [uploadingAudio, setUploadingAudio] = useState(false)
  const [error, setError] = useState('')
  const [errorTick, setErrorTick] = useState(0)
  const [activeSection, setActiveSection] = useState<'basic' | 'content' | 'location' | 'classification'>('basic')

  const set = (key: keyof FormData, value: any) => setForm(prev => ({ ...prev, [key]: value }))

  // Automatic translation suggestions from the Manobo transcription (debounced). They are never written
  // into a field by themselves: the user inserts one with a click and is asked to review it.
  const [compare, setCompare] = useState<{ translation: boolean; bisayaTranslation: boolean }>({ translation: false, bisayaTranslation: false })
  const hasTranscription = !!form.transcription?.trim()
  const sugEn = useAutoTranslate(form.transcription || '', 'msm', 'en', { enabled: hasTranscription && (!form.translation?.trim() || compare.translation) })
  const sugCeb = useAutoTranslate(form.transcription || '', 'msm', 'ceb', { enabled: hasTranscription && (!form.bisayaTranslation?.trim() || compare.bisayaTranslation) })
  // Speech recognition: off unless an ASR service is configured on the server (no verified model for Agusan Manobo)
  const [asr, setAsr] = useState<{ configured: boolean; model?: string; reason?: string } | null>(null)
  const [drafting, setDrafting] = useState(false)
  useEffect(() => {
    fetch('/api/ml/transcribe').then(r => (r.ok ? r.json() : null)).then(d => d && setAsr(d)).catch(() => {})
  }, [])
  const requestDraft = async () => {
    if (form.transcription?.trim() && !window.confirm('Replace the current transcription with a speech-recognition draft?')) return
    setDrafting(true)
    setError('')
    try {
      const res = await fetch('/api/ml/transcribe', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ audioUrl: form.audioFile }) })
      const data = await res.json()
      if (!res.ok) throw new Error(data.error || 'Speech recognition failed')
      setForm(prev => ({
        ...prev,
        transcription: data.draft,
        transcriptionSource: 'AUTOMATIC_DRAFT',
        transcriptionNotes: `Draft produced by ${data.model} on ${new Date().toISOString().slice(0, 10)}.`,
      }))
      setTranslationNotice(`Inserted a speech-recognition draft (${data.model}). It is NOT a transcription until a person has listened to the recording and corrected it.`)
    } catch (err: any) {
      raiseError(err?.message || 'Speech recognition failed')
    } finally {
      setDrafting(false)
    }
  }

  const insertSuggestion = (field: 'translation' | 'bisayaTranslation', st: typeof sugEn) => {
    const r = st.result
    if (!r) return
    if (form[field]?.trim() && !window.confirm('Replace the translation already in this field with the automatic one?')) return
    set(field, r.translatedText)
    const cov = r.coverage
    setTranslationNotice(
      `Inserted the automatic ${field === 'translation' ? 'English' : 'Bisaya (Cebuano)'} translation` +
        (cov ? ` (${cov.translatedWords}/${cov.totalWords} words found in the lexicon)` : '') +
        (cov?.quality.level === 'VERIFIED_PHRASE'
          ? '. It matches a verified translation from the source studies; check that it fits this text.'
          : '. It is a word-by-word draft: review and correct it before saving.')
    )
  }

  // Genre and theme choices from the taxonomy and the rule base in the database
  const { genres: taxonomyGenres } = useGenreTaxonomy()
  const [themeOptions, setThemeOptions] = useState<GenreDef[]>([])
  useEffect(() => { fetchThemeOptions().then(setThemeOptions) }, [])
  useEffect(() => {
    if (!form.genre && taxonomyGenres.length > 0) set('genre', taxonomyGenres[0].code)
  }, [taxonomyGenres, form.genre])
  // keep a value already on the entry visible even if it is not (or no longer) in the lists
  const genreChoices: GenreDef[] = form.genre && !taxonomyGenres.some(g => g.code === form.genre)
    ? [...taxonomyGenres, { code: form.genre, title: prettyCode(form.genre) }]
    : taxonomyGenres
  const themeChoices: GenreDef[] = [
    ...themeOptions,
    ...form.themes.filter(t => !themeOptions.some(o => o.code === t)).map(t => ({ code: t, title: prettyCode(t) })),
  ]

  const raiseError = (msg: string) => {
    setError(msg)
    setErrorTick(t => t + 1)
    showToast('error', msg)
  }

  const toggleTheme = (theme: string) => {
    set('themes', form.themes.includes(theme)
      ? form.themes.filter(t => t !== theme)
      : [...form.themes, theme])
  }

  const MAX_AUDIO_MB = 10

  const handleAudioUpload = async (file: File) => {
    if (file.size > MAX_AUDIO_MB * 1024 * 1024) {
      raiseError(`"${file.name}" is too large. Please upload a file under ${MAX_AUDIO_MB}MB.`)
      return
    }
    if (file.type && !ALLOWED_AUDIO_TYPES.includes(file.type)) {
      raiseError(`"${file.name}" isn't a supported audio format. Please upload an MP3, WAV, OGG, or M4A file.`)
      return
    }

    setUploadingAudio(true)
    setError('')
    try {
      // Uploaded straight from the browser to Supabase Storage rather than
      // through our own API route — Vercel's serverless functions cap
      // request bodies at ~4.5MB, which a real audio clip can exceed, so
      // routing it through our server would just hit that ceiling again.
      const ext = (file.name.split('.').pop() || 'mp3').toLowerCase()
      const path = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${ext}`

      const { error: uploadError } = await supabase.storage
        .from(AUDIO_BUCKET)
        .upload(path, file, { contentType: file.type || 'audio/mpeg', upsert: false })

      if (uploadError) throw new Error(uploadError.message || 'Upload failed.')

      const { data } = supabase.storage.from(AUDIO_BUCKET).getPublicUrl(path)
      set('audioFile', data.publicUrl)
      showToast('success', 'Audio file uploaded successfully.')

      // Best-effort: read the real duration straight from the file so the
      // narrator doesn't have to time it and type it in by hand.
      const probe = new Audio(URL.createObjectURL(file))
      probe.addEventListener('loadedmetadata', () => {
        if (probe.duration && isFinite(probe.duration)) {
          set('audioDuration', Math.round(probe.duration).toString())
        }
      })
    } catch (err: any) {
      raiseError(err?.message || 'Failed to upload audio file.')
    } finally {
      setUploadingAudio(false)
    }
  }

  const clearAudio = () => {
    set('audioFile', '')
    set('audioDuration', '')
  }

  const handleAutoTranslate = async (
    field: 'manoboTitle' | 'transcription' | 'translation' | 'bisayaTranslation'
  ) => {
    let sourceText = ''
    let sourceLang: 'en' | 'msm' | 'ceb' = 'en'
    let targetLang: 'msm' | 'en' | 'ceb' = 'msm'

    if (field === 'manoboTitle') {
      sourceText = form.title || form.englishTitle || form.bisayaTranslation
      sourceLang = form.title || form.englishTitle ? 'en' : 'ceb'
      targetLang = 'msm'
    } else if (field === 'transcription') {
      sourceText = form.content || form.translation || form.bisayaTranslation
      sourceLang = form.content || form.translation ? 'en' : 'ceb'
      targetLang = 'msm'
    } else if (field === 'translation') {
      sourceText = form.transcription || form.bisayaTranslation
      sourceLang = form.transcription ? 'msm' : 'ceb'
      targetLang = 'en'
    } else if (field === 'bisayaTranslation') {
      if (form.transcription) {
        sourceText = form.transcription
        sourceLang = 'msm'
        targetLang = 'ceb'
      } else if (form.content || form.translation) {
        sourceText = form.content || form.translation
        sourceLang = 'en'
        targetLang = 'ceb'
      }
    }

    if (!sourceText) {
      const msg =
        field === 'bisayaTranslation'
          ? 'Please enter Manobo original text or English translation first before auto-translating to Bisaya.'
          : field === 'translation'
            ? 'Please enter Manobo transcription or Bisaya text first before auto-translating to English.'
            : `Please fill the source text before auto-translating to ${field}.`
      raiseError(msg)
      return
    }

    if (
      (field === 'transcription' || field === 'manoboTitle') &&
      !window.confirm(
        'This writes a word-by-word lexicon rendering into the Manobo field. A transcription must come from the recording or the source document; use this only as a draft and have it checked by a speaker. Continue?'
      )
    ) return

    setTranslatingField(field)
    setError('')
    setTranslationNotice(null)

    try {
      const res = await fetch('/api/translate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text: sourceText, sourceLang, targetLang }),
      })
      const data = await res.json()
      if (data.result?.translatedText) {
        set(field, data.result.translatedText)
        const targetLabel =
          field === 'bisayaTranslation'
            ? 'Bisaya (Cebuano)'
            : field === 'translation'
              ? 'English'
              : 'Agusan Manobo'
        const cov = data.result.coverage
        setTranslationNotice(
          `Auto-translated to ${targetLabel} with the ManoboLit lexicon` +
            (cov ? ` (${cov.translatedWords}/${cov.totalWords} words found in the lexicon — coverage, not accuracy)` : '') +
            '. Review and correct it before saving.'
        )
      } else {
        throw new Error('No translation returned')
      }
    } catch {
      raiseError('Translation request failed.')
    } finally {
      setTranslatingField(null)
    }
  }

  const runClassification = async () => {
    if (!form.content) { raiseError('Enter content first to classify.'); return }
    setClassifying(true)
    setError('')
    try {
      const res = await fetch('/api/classify', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text: form.content, additionalContext: form.transcription }),
      })
      const data = await res.json()
      setClassResult(data.result)
      setActiveSection('classification')
      showToast('success', 'Classification complete.')
    } catch { raiseError('Classification failed. Please try again.') }
    finally { setClassifying(false) }
  }

  const acceptClassification = (genre: string, themes: string[]) => {
    set('genre', genre)
    set('themes', themes)
    setClassResult(null)
    setActiveSection('basic')
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!form.title || !form.content || !form.source || !form.province || !form.municipality || !form.communityLocation || !form.genre) {
      raiseError('Please fill all required fields.')
      return
    }
    setSaving(true)
    setError('')
    try {
      const url = mode === 'edit' && initialData?.id
        ? `/api/entries/${initialData.id}`
        : '/api/entries'
      const method = mode === 'edit' ? 'PUT' : 'POST'

      const res = await fetch(url, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ...form,
          audioDuration: form.audioDuration ? Number(form.audioDuration) : null,
          yearCollected: form.yearCollected ? Number(form.yearCollected) : null,
          culturalElements: form.culturalElements.split(',').map(s => s.trim()).filter(Boolean),
        }),
      })

      const data = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(data.error || 'Save failed')
      showToast('success', mode === 'create' ? 'Entry created successfully.' : 'Changes saved successfully.')
      // Editing a verified entry changes the training data; the server skips retraining if nothing changed
      if (mode === 'edit') requestAutoRetrain()
      router.push(`/archive/${data.entry.id}`)
    } catch (err: any) {
      raiseError(err?.message && err.message !== 'Save failed' ? `Could not save: ${err.message}` : 'Failed to save entry. Please try again.')
    } finally {
      setSaving(false)
    }
  }

  const inputStyle: React.CSSProperties = {
    width: '100%', padding: '10px 14px',
    background: 'var(--bg-input)', border: '1px solid var(--border-color)',
    borderRadius: '8px', color: 'var(--text-primary)',
    fontSize: '14px', fontFamily: 'Inter, sans-serif',
    outline: 'none', boxSizing: 'border-box',
  }
  const labelStyle: React.CSSProperties = {
    fontSize: '12px', fontWeight: 600, color: 'var(--text-secondary)',
    letterSpacing: '0.05em', marginBottom: '6px', display: 'block',
  }
  const sectionStyle: React.CSSProperties = {
    background: 'var(--bg-surface)', border: '1px solid var(--border-color)',
    borderRadius: '12px', padding: '20px', marginBottom: '16px',
  }

  const sections = [
    { id: 'basic', label: '📋 Basic Info' },
    { id: 'content', label: '📝 Content' },
    { id: 'location', label: '📍 Location' },
    { id: 'classification', label: '🧠 Classification' },
  ] as const

  return (
    <form onSubmit={handleSubmit} style={{ fontFamily: 'Inter, sans-serif', color: 'var(--text-primary)' }}>
      {/* Section Tabs */}
      <div style={{ display: 'flex', gap: '8px', marginBottom: '20px', flexWrap: 'wrap' }}>
        {sections.map(s => (
          <button key={s.id} type="button" onClick={() => setActiveSection(s.id)}
            className="btn-anim"
            style={{
              padding: '8px 16px', border: 'none', borderRadius: '8px', cursor: 'pointer',
              fontSize: '13px', fontWeight: 600,
              background: activeSection === s.id ? 'linear-gradient(135deg, var(--primary-red), var(--primary-red-dark))' : 'var(--bg-input)',
              color: activeSection === s.id ? '#fff' : 'var(--text-secondary)',
            }}
          >{s.label}</button>
        ))}
      </div>

      {error && (
        <div key={errorTick} className="anim-shake" style={{ background: 'rgba(239, 68, 68, 0.1)', border: '1px solid #ef4444', borderRadius: '8px', padding: '10px 14px', marginBottom: '16px', color: '#e11d48', fontSize: '14px' }}>
          ⚠️ {error}
        </div>
      )}

      {translationNotice && (
        <div className="anim-slide-down" style={{ background: 'rgba(16, 185, 129, 0.1)', border: '1px solid #10b981', borderRadius: '8px', padding: '10px 14px', marginBottom: '16px', color: '#10b981', fontSize: '13px', fontWeight: 600 }}>
          {translationNotice}
        </div>
      )}

      {/* Basic Info */}
      {activeSection === 'basic' && (
        <div key="basic" className="anim-fade-in" style={sectionStyle}>
          <h3 style={{ margin: '0 0 16px', fontSize: '16px', fontWeight: 700 }}>Basic Information</h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div style={{ gridColumn: '1 / -1' }}>
              <label style={labelStyle}>TITLE *</label>
              <input className="input-anim" style={inputStyle} value={form.title} onChange={e => set('title', e.target.value)} placeholder="Entry title" required />
            </div>
            <div>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '6px' }}>
                <label style={{ ...labelStyle, marginBottom: 0 }}>MANOBO TITLE</label>
                <button
                  type="button"
                  onClick={() => handleAutoTranslate('manoboTitle')}
                  disabled={translatingField === 'manoboTitle' || (!form.title && !form.englishTitle)}
                  style={{
                    background: 'transparent', border: 'none', color: '#38bdf8', fontSize: '11px', fontWeight: 700, cursor: 'pointer', padding: 0
                  }}
                >
                  {translatingField === 'manoboTitle' ? '⏳ Translating...' : '🌐 Auto-Translate (ManoboLit Lexicon)'}
                </button>
              </div>
              <input className="input-anim" style={inputStyle} value={form.manoboTitle} onChange={e => set('manoboTitle', e.target.value)} placeholder="Title in Manobo language" />
            </div>
            <div>
              <label style={labelStyle}>ENGLISH TITLE</label>
              <input className="input-anim" style={inputStyle} value={form.englishTitle} onChange={e => set('englishTitle', e.target.value)} placeholder="English title" />
            </div>
            <div>
              <label style={labelStyle}>ENTRY TYPE *</label>
              <select className="input-anim" style={inputStyle} value={form.type} onChange={e => set('type', e.target.value)}>
                <option value="ORAL_LITERATURE">📖 Oral Literature</option>
                <option value="FOLK_SONG">🎵 Folk Song</option>
              </select>
            </div>
            <div>
              <label style={labelStyle}>SOURCE *</label>
              <input className="input-anim" style={inputStyle} value={form.source} onChange={e => set('source', e.target.value)} placeholder="e.g. Catipay & Curato (2024)" required />
            </div>
            <div>
              <label style={labelStyle}>NARRATOR</label>
              <input className="input-anim" style={inputStyle} value={form.narrator} onChange={e => set('narrator', e.target.value)} placeholder="Name of narrator" />
            </div>
            <div>
              <label style={labelStyle}>SINGER (FOLK SONGS)</label>
              <input className="input-anim" style={inputStyle} value={form.singer} onChange={e => set('singer', e.target.value)} placeholder="Name of the singer / performer" />
            </div>
            <div>
              <label style={labelStyle}>YEAR COLLECTED</label>
              <input style={inputStyle} type="number" value={form.yearCollected} onChange={e => set('yearCollected', e.target.value)} placeholder="e.g. 2023" min="1900" max="2100" />
            </div>
            <div>
              <label style={labelStyle}>ORDER IN SOURCE</label>
              <input style={inputStyle} type="number" value={form.sourceOrder} onChange={e => set('sourceOrder', e.target.value)} placeholder="e.g. 1 (song 1 of the source study)" min="1" />
            </div>
            <div style={{ gridColumn: '1 / -1' }}>
              <label style={{ display: 'flex', alignItems: 'center', gap: '10px', fontSize: '13px', cursor: 'pointer' }}>
                <input type="checkbox" checked={form.isPinned} onChange={e => set('isPinned', e.target.checked)} />
                <span>📌 <b>Pin to top</b> — list this entry first in the Archive Explorer</span>
              </label>
            </div>
            <div style={{ gridColumn: '1 / -1' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '6px' }}>
                <label style={{ ...labelStyle, marginBottom: 0 }}>AUDIO RECORDING</label>
                {form.audioFile && !uploadingAudio && (
                  <button
                    type="button"
                    onClick={clearAudio}
                    className="btn-anim"
                    style={{ background: 'transparent', border: 'none', color: '#ef4444', fontSize: '11px', fontWeight: 700, cursor: 'pointer', padding: 0 }}
                  >
                    ✕ Remove
                  </button>
                )}
              </div>
              <input
                id="audio-upload-input"
                type="file"
                accept="audio/mpeg,audio/mp3,audio/wav,audio/ogg,audio/mp4,audio/x-m4a,audio/aac,.mp3,.wav,.ogg,.m4a"
                disabled={uploadingAudio}
                style={{ display: 'none' }}
                onChange={e => {
                  const file = e.target.files?.[0]
                  if (file) handleAudioUpload(file)
                  e.target.value = ''
                }}
              />
              <label
                htmlFor="audio-upload-input"
                className="btn-anim input-anim"
                style={{
                  display: 'flex', alignItems: 'center', gap: '10px',
                  padding: '12px 14px', borderRadius: '8px',
                  border: `1.5px dashed var(--border-hover)`,
                  background: 'var(--bg-input)', fontSize: '13px', color: 'var(--text-secondary)',
                  cursor: uploadingAudio ? 'default' : 'pointer',
                }}
              >
                {uploadingAudio ? (
                  <>
                    <span className="btn-spinner" style={{ borderTopColor: 'var(--primary-red-dark)' }} aria-hidden="true" />
                    Uploading…
                  </>
                ) : form.audioFile ? (
                  <>
                    <span>🎵</span>
                    <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', flex: 1 }}>
                      {decodeURIComponent(form.audioFile.split('/').pop() || form.audioFile)}
                    </span>
                    <span style={{ color: 'var(--primary-red-dark)', fontWeight: 700, fontSize: '12px', flexShrink: 0 }}>Change file</span>
                  </>
                ) : (
                  <>
                    <span>⬆️</span>
                    Click to upload an MP3, WAV, OGG, or M4A recording (max {MAX_AUDIO_MB}MB)
                  </>
                )}
              </label>
              {form.audioFile && (
                <audio
                  key={form.audioFile}
                  controls
                  src={form.audioFile}
                  className="anim-fade-in"
                  style={{ width: '100%', marginTop: '10px', height: '36px' }}
                />
              )}
            </div>
            <div>
              <label style={labelStyle}>AUDIO DURATION (seconds)</label>
              <input className="input-anim" style={inputStyle} type="number" value={form.audioDuration} onChange={e => set('audioDuration', e.target.value)} placeholder="Auto-filled after upload, or enter manually" />
            </div>
          </div>
        </div>
      )}

      {/* Content */}
      {activeSection === 'content' && (
        <div key="content" className="anim-fade-in" style={sectionStyle}>
          <h3 style={{ margin: '0 0 16px', fontSize: '16px', fontWeight: 700 }}>Content</h3>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
            <div>
              <label style={labelStyle}>EXPLANATION / ANALYSIS (ENGLISH) *</label>
              <textarea className="input-anim" style={{ ...inputStyle, minHeight: '120px', resize: 'vertical' }} value={form.content} onChange={e => set('content', e.target.value)} placeholder="Enter English explanation, description, or analysis of the piece..." required />
            </div>
            {form.audioFile && (
              <div style={{ display: 'grid', gap: '8px' }}>
                <TranscriptionPlayer src={form.audioFile} label="RECORDING — LISTEN WHILE YOU TRANSCRIBE" />
                {asr?.configured ? (
                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                    <button type="button" onClick={requestDraft} disabled={drafting} style={{ padding: '5px 10px', borderRadius: '6px', border: '1px solid #38bdf8', background: 'transparent', color: '#38bdf8', fontWeight: 700, fontSize: '12px', cursor: drafting ? 'default' : 'pointer' }}>
                      {drafting ? '⏳ Recognising…' : `🎙 Draft with speech recognition (${asr.model})`}
                    </button>
                    <span style={{ fontSize: '11px', color: 'var(--text-secondary)' }}>A draft only: it must be checked against the recording.</span>
                  </div>
                ) : asr ? (
                  <div data-testid="asr-unavailable" style={{ fontSize: '11.5px', color: 'var(--text-secondary)' }}>🎙 {asr.reason}</div>
                ) : null}
              </div>
            )}
            <div>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '6px' }}>
                <label style={{ ...labelStyle, marginBottom: 0 }}>MANOBO / ORIGINAL TEXT (TRANSCRIPTION)</label>
                <button
                  type="button"
                  onClick={() => handleAutoTranslate('transcription')}
                  disabled={translatingField === 'transcription' || (!form.content && !form.translation && !form.bisayaTranslation)}
                  style={{
                    background: 'transparent', border: 'none', color: '#38bdf8', fontSize: '11px', fontWeight: 700, cursor: (!form.content && !form.translation && !form.bisayaTranslation) ? 'default' : 'pointer', padding: 0
                  }}
                  title="Auto-translate to Agusan Manobo using ManoboLit Reference Lexicon"
                >
                  {translatingField === 'transcription' ? '⏳ Translating...' : '🌐 Auto-Translate (Manobo)'}
                </button>
              </div>
              <textarea className="input-anim" style={{ ...inputStyle, minHeight: '100px', resize: 'vertical' }} value={form.transcription} onChange={e => set('transcription', e.target.value)} placeholder="Enter the original text in Manobo or Cebuano as collected..." />
              {(form.transcription?.trim() || form.transcriptionSource) && (
                <div aria-label="Transcription provenance" style={{ marginTop: '8px', padding: '10px 12px', border: '1px dashed var(--border-color)', borderRadius: '8px', display: 'grid', gap: '8px', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))' }}>
                  <div style={{ gridColumn: '1 / -1' }}>
                    <label style={labelStyle} htmlFor="transcription-source">HOW WAS THIS TRANSCRIPTION MADE?</label>
                    <select id="transcription-source" style={inputStyle} value={form.transcriptionSource} onChange={e => set('transcriptionSource', e.target.value)}>
                      <option value="">Not recorded</option>
                      <option value="SOURCE_DOCUMENT">{TRANSCRIPTION_SOURCE_LABEL.SOURCE_DOCUMENT}</option>
                      <option value="MANUAL_FROM_RECORDING">{TRANSCRIPTION_SOURCE_LABEL.MANUAL_FROM_RECORDING}</option>
                      <option value="AUTOMATIC_REVIEWED">{TRANSCRIPTION_SOURCE_LABEL.AUTOMATIC_REVIEWED}</option>
                      <option value="AUTOMATIC_DRAFT" disabled={form.transcriptionSource !== 'AUTOMATIC_DRAFT'}>{TRANSCRIPTION_SOURCE_LABEL.AUTOMATIC_DRAFT}</option>
                    </select>
                  </div>
                  {form.transcriptionSource === 'AUTOMATIC_DRAFT' && (
                    <label style={{ gridColumn: '1 / -1', display: 'flex', gap: '8px', alignItems: 'flex-start', fontSize: '12.5px', color: '#b45309' }}>
                      <input type="checkbox" onChange={e => e.target.checked && set('transcriptionSource', 'AUTOMATIC_REVIEWED')} />
                      <span>I listened to the whole recording and corrected this draft. (Until then the entry cannot be verified.)</span>
                    </label>
                  )}
                  <div>
                    <label style={labelStyle} htmlFor="transcribed-by">TRANSCRIBED / REVIEWED BY</label>
                    <input id="transcribed-by" style={inputStyle} value={form.transcribedBy} onChange={e => set('transcribedBy', e.target.value)} placeholder="Name" />
                  </div>
                  <div>
                    <label style={labelStyle} htmlFor="transcribed-at">DATE</label>
                    <input id="transcribed-at" type="date" style={inputStyle} value={form.transcribedAt} onChange={e => set('transcribedAt', e.target.value)} />
                  </div>
                  <div style={{ gridColumn: '1 / -1' }}>
                    <label style={labelStyle} htmlFor="transcription-notes">TRANSCRIPTION NOTES</label>
                    <input id="transcription-notes" style={inputStyle} value={form.transcriptionNotes} onChange={e => set('transcriptionNotes', e.target.value)} placeholder="e.g. unclear passage at 0:42; speaker's dialect" />
                  </div>
                </div>
              )}
            </div>
            <div>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '6px' }}>
                <label style={{ ...labelStyle, marginBottom: 0 }}>ENGLISH TRANSLATION</label>
                <button
                  type="button"
                  onClick={() => handleAutoTranslate('translation')}
                  disabled={translatingField === 'translation' || (!form.transcription && !form.bisayaTranslation)}
                  style={{
                    background: 'transparent', border: 'none', color: '#38bdf8', fontSize: '11px', fontWeight: 700, cursor: (!form.transcription && !form.bisayaTranslation) ? 'default' : 'pointer', padding: 0
                  }}
                  title="Auto-translate to English using ManoboLit Reference Lexicon"
                >
                  {translatingField === 'translation' ? '⏳ Translating...' : '🌐 Auto-Translate (English)'}
                </button>
              </div>
              <textarea className="input-anim" style={{ ...inputStyle, minHeight: '100px', resize: 'vertical' }} value={form.translation} onChange={e => set('translation', e.target.value)} placeholder="Enter the English translation..." />
              {hasTranscription && (!form.translation?.trim() || compare.translation) && (
                <div style={{ marginTop: '8px' }}>
                  <TranslationSuggestion
                    title="SUGGESTED ENGLISH"
                    state={sugEn}
                    action={{
                      label: form.translation?.trim() ? 'Replace with this translation' : 'Use this translation',
                      onClick: () => insertSuggestion('translation', sugEn),
                      // nothing translated: the "translation" would only repeat the Manobo words
                      disabled: sugEn.result?.coverage?.quality.level === 'NONE',
                      note: sugEn.result?.coverage?.quality.level === 'NONE'
                        ? 'No word was found in the lexicon, so there is nothing to insert; write this translation yourself.'
                        : 'Inserted text is a draft to review, not a verified translation.',
                    }}
                  />
                </div>
              )}
              {hasTranscription && !!form.translation?.trim() && (
                <button
                  type="button"
                  onClick={() => setCompare(c => ({ ...c, translation: !c.translation }))}
                  style={{ marginTop: '6px', background: 'transparent', border: 'none', color: '#38bdf8', fontSize: '11px', fontWeight: 700, cursor: 'pointer', padding: 0 }}
                >
                  {compare.translation ? 'Hide the automatic translation' : 'Compare with the automatic translation'}
                </button>
              )}
            </div>
            <div>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '6px' }}>
                <label style={{ ...labelStyle, marginBottom: 0 }}>BISAYA (CEBUANO) TRANSLATION</label>
                <button
                  type="button"
                  onClick={() => handleAutoTranslate('bisayaTranslation')}
                  disabled={translatingField === 'bisayaTranslation' || (!form.transcription && !form.content && !form.translation)}
                  style={{
                    background: 'transparent',
                    border: 'none',
                    color: '#38bdf8',
                    fontSize: '11px',
                    fontWeight: 700,
                    cursor: (!form.transcription && !form.content && !form.translation) ? 'default' : 'pointer',
                    padding: 0,
                  }}
                  title="Auto-translate to Bisaya (Cebuano) using ManoboLit Reference Lexicon"
                >
                  {translatingField === 'bisayaTranslation' ? '⏳ Translating...' : '🌐 Auto-Translate (Bisaya / Cebuano)'}
                </button>
              </div>
              <textarea className="input-anim" style={{ ...inputStyle, minHeight: '100px', resize: 'vertical' }} value={form.bisayaTranslation} onChange={e => set('bisayaTranslation', e.target.value)} placeholder="Enter the Bisaya (Cebuano) translation..." />
              {hasTranscription && (!form.bisayaTranslation?.trim() || compare.bisayaTranslation) && (
                <div style={{ marginTop: '8px' }}>
                  <TranslationSuggestion
                    title="SUGGESTED BISAYA (CEBUANO)"
                    state={sugCeb}
                    action={{
                      label: form.bisayaTranslation?.trim() ? 'Replace with this translation' : 'Use this translation',
                      onClick: () => insertSuggestion('bisayaTranslation', sugCeb),
                      // nothing translated: the "translation" would only repeat the Manobo words
                      disabled: sugCeb.result?.coverage?.quality.level === 'NONE',
                      note: sugCeb.result?.coverage?.quality.level === 'NONE'
                        ? 'No word was found in the lexicon, so there is nothing to insert; write this translation yourself.'
                        : 'Inserted text is a draft to review, not a verified translation.',
                    }}
                  />
                </div>
              )}
              {hasTranscription && !!form.bisayaTranslation?.trim() && (
                <button
                  type="button"
                  onClick={() => setCompare(c => ({ ...c, bisayaTranslation: !c.bisayaTranslation }))}
                  style={{ marginTop: '6px', background: 'transparent', border: 'none', color: '#38bdf8', fontSize: '11px', fontWeight: 700, cursor: 'pointer', padding: 0 }}
                >
                  {compare.bisayaTranslation ? 'Hide the automatic translation' : 'Compare with the automatic translation'}
                </button>
              )}
            </div>
            <div>
              <label style={labelStyle}>CULTURAL ELEMENTS (comma-separated)</label>
              <input className="input-anim" style={inputStyle} value={form.culturalElements} onChange={e => set('culturalElements', e.target.value)} placeholder="e.g. Great Spirit, First Man and Woman, Creation Narrative" />
            </div>
            <button
              type="button"
              onClick={runClassification}
              disabled={classifying || !form.content}
              className="btn-anim"
              style={{
                padding: '10px 20px', display: 'inline-flex', alignItems: 'center', gap: '8px',
                background: classifying ? 'var(--bg-input)' : 'linear-gradient(135deg, var(--primary-red), var(--primary-red-dark))',
                border: 'none', borderRadius: '8px', color: classifying ? 'var(--text-muted)' : '#fff', cursor: classifying ? 'default' : 'pointer',
                fontSize: '14px', fontWeight: 600, alignSelf: 'flex-start',
              }}
            >
              {classifying && <span className="btn-spinner" aria-hidden="true" />}
              {classifying ? 'Classifying...' : '🧠 Run Auto-Classification'}
            </button>
          </div>
        </div>
      )}

      {/* Location */}
      {activeSection === 'location' && (
        <div key="location" className="anim-fade-in" style={sectionStyle}>
          <h3 style={{ margin: '0 0 16px', fontSize: '16px', fontWeight: 700 }}>Location Details</h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label style={labelStyle}>PROVINCE *</label>
              <select className="input-anim" style={inputStyle} value={form.province} onChange={e => set('province', e.target.value)} required>
                {PROVINCES.map(p => <option key={p}>{p}</option>)}
              </select>
            </div>
            <div>
              <label style={labelStyle}>MUNICIPALITY *</label>
              <input className="input-anim" style={inputStyle} value={form.municipality} onChange={e => set('municipality', e.target.value)} placeholder="Municipality" required />
            </div>
            <div>
              <label style={labelStyle}>BARANGAY</label>
              <input className="input-anim" style={inputStyle} value={form.barangay} onChange={e => set('barangay', e.target.value)} placeholder="Barangay" />
            </div>
            <div>
              <label style={labelStyle}>COMMUNITY LOCATION *</label>
              <input className="input-anim" style={inputStyle} value={form.communityLocation} onChange={e => set('communityLocation', e.target.value)} placeholder="e.g. Sitio Kalibutan" required />
            </div>
          </div>
        </div>
      )}

      {/* Classification */}
      {activeSection === 'classification' && (
        <div key="classification" className="anim-fade-in" style={sectionStyle}>
          <h3 style={{ margin: '0 0 16px', fontSize: '16px', fontWeight: 700 }}>Genre & Theme Classification</h3>

          {classResult && (
            <div style={{ marginBottom: '20px' }}>
              <ClassificationViewer
                result={classResult}
                onAccept={acceptClassification}
                onClose={() => setClassResult(null)}
              />
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
            <div>
              <label style={labelStyle}>GENRE (EUGENIO 1996) *</label>
              <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                {genreChoices.map(({ code: g, title }) => (
                  <label key={g} style={{ display: 'flex', alignItems: 'center', gap: '8px', cursor: 'pointer', fontSize: '14px', color: form.genre === g ? 'var(--text-primary)' : 'var(--text-secondary)' }}>
                    <input type="radio" name="genre" value={g} checked={form.genre === g} onChange={() => set('genre', g)} style={{ accentColor: 'var(--primary-red)' }} />
                    {title}
                  </label>
                ))}
              </div>
            </div>
            <div>
              <label style={labelStyle}>THEMES (ANDRES 1985)</label>
              <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                {themeChoices.map(({ code: t, title }) => (
                  <label key={t} style={{ display: 'flex', alignItems: 'center', gap: '8px', cursor: 'pointer', fontSize: '13px', color: form.themes.includes(t) ? 'var(--text-primary)' : 'var(--text-secondary)' }}>
                    <input type="checkbox" checked={form.themes.includes(t)} onChange={() => toggleTheme(t)} style={{ accentColor: 'var(--primary-red)' }} />
                    {title}
                  </label>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Submit */}
      <div style={{ display: 'flex', gap: '10px', justifyContent: 'flex-end', marginTop: '8px', flexWrap: 'wrap' }}>
        <button type="button" onClick={() => router.back()} className="btn-anim"
          style={{ padding: '10px 24px', background: 'transparent', border: '1px solid var(--border-hover)', borderRadius: '8px', color: 'var(--text-secondary)', cursor: 'pointer', fontSize: '14px' }}>
          Cancel
        </button>
        <button type="submit" disabled={saving} className="btn-anim"
          style={{ padding: '10px 28px', display: 'inline-flex', alignItems: 'center', gap: '8px', background: saving ? 'var(--bg-input)' : 'linear-gradient(135deg, var(--primary-red), var(--primary-red-dark))', border: 'none', borderRadius: '8px', color: saving ? 'var(--text-muted)' : '#fff', cursor: saving ? 'default' : 'pointer', fontSize: '14px', fontWeight: 700 }}>
          {saving && <span className="btn-spinner" aria-hidden="true" />}
          {saving ? 'Saving...' : mode === 'create' ? '✓ Create Entry' : '✓ Save Changes'}
        </button>
      </div>
    </form>
  )
}
