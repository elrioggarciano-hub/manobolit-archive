'use client'

// Audio player for transcribing by ear: slower playback, 3-second skips, and keyboard shortcuts that
// work while the cursor is in the transcription box (Alt+K play/pause, Alt+J back 3 s, Alt+L forward 3 s).

import { useEffect, useRef, useState } from 'react'

const fmt = (s: number) => (isFinite(s) ? `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}` : '0:00')

export default function TranscriptionPlayer({ src, label = 'RECORDING' }: { src: string; label?: string }) {
  const ref = useRef<HTMLAudioElement>(null)
  const [playing, setPlaying] = useState(false)
  const [time, setTime] = useState(0)
  const [duration, setDuration] = useState(0)
  const [rate, setRate] = useState(1)

  const toggle = () => { const a = ref.current; if (!a) return; if (a.paused) a.play().catch(() => {}); else a.pause() }
  const skip = (d: number) => { const a = ref.current; if (a) a.currentTime = Math.max(0, Math.min((a.duration || 0), a.currentTime + d)) }

  useEffect(() => { if (ref.current) ref.current.playbackRate = rate }, [rate, src])
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (!e.altKey || e.ctrlKey || e.metaKey) return
      const k = e.key.toLowerCase()
      if (k === 'k') { e.preventDefault(); toggle() }
      else if (k === 'j') { e.preventDefault(); skip(-3) }
      else if (k === 'l') { e.preventDefault(); skip(3) }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  const btn: React.CSSProperties = { padding: '4px 10px', borderRadius: '4px', border: '1px solid rgba(148,163,184,0.5)', background: 'transparent', color: 'inherit', fontSize: '12px', fontWeight: 700, cursor: 'pointer' }
  return (
    <div aria-label="Transcription player" style={{ border: '1px solid rgba(148,163,184,0.35)', borderRadius: '6px', padding: '10px 12px', fontSize: '12px' }}>
      <div style={{ fontSize: '9.5px', fontWeight: 800, letterSpacing: '0.05em', opacity: 0.75, marginBottom: '6px' }}>{label}</div>
      <audio
        ref={ref}
        src={src}
        preload="metadata"
        onPlay={() => setPlaying(true)}
        onPause={() => setPlaying(false)}
        onTimeUpdate={e => setTime(e.currentTarget.currentTime)}
        onLoadedMetadata={e => { setDuration(e.currentTarget.duration); e.currentTarget.playbackRate = rate }}
        style={{ display: 'none' }}
      />
      <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap' }}>
        <button type="button" style={btn} onClick={() => skip(-3)} title="Back 3 seconds (Alt+J)">⏪ 3 s</button>
        <button type="button" style={{ ...btn, minWidth: '76px' }} onClick={toggle} title="Play / pause (Alt+K)">{playing ? '⏸ Pause' : '▶ Play'}</button>
        <button type="button" style={btn} onClick={() => skip(3)} title="Forward 3 seconds (Alt+L)">3 s ⏩</button>
        <span data-testid="player-time" style={{ fontVariantNumeric: 'tabular-nums', minWidth: '84px', textAlign: 'center' }}>{fmt(time)} / {fmt(duration)}</span>
        <label style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
          Speed
          <select aria-label="Playback speed" value={rate} onChange={e => setRate(Number(e.target.value))} style={{ background: 'transparent', color: 'inherit', border: '1px solid rgba(148,163,184,0.5)', borderRadius: '4px', fontSize: '12px', padding: '2px 4px' }}>
            {[0.5, 0.75, 1].map(r => <option key={r} value={r} style={{ color: '#111' }}>{r}×</option>)}
          </select>
        </label>
      </div>
      <input
        type="range"
        aria-label="Position"
        min={0}
        max={duration || 0}
        step={0.1}
        value={Math.min(time, duration || 0)}
        onChange={e => { if (ref.current) ref.current.currentTime = Number(e.target.value) }}
        style={{ width: '100%', marginTop: '6px' }}
      />
      <div style={{ fontSize: '10.5px', opacity: 0.65 }}>Shortcuts while typing: Alt+K play/pause · Alt+J back 3 s · Alt+L forward 3 s</div>
    </div>
  )
}
