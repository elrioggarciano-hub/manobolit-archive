'use client'

import { useEffect, useRef, useState } from 'react'

interface Props {
  value: number
  duration?: number
  formatter?: (n: number) => string
}

// Shows the real number from the first render (so a screenshot or a slow device never shows 0).
// A number that starts below the fold counts up from 0 once it scrolls into view;
// one already on screen is shown as-is. Skipped entirely under prefers-reduced-motion.
export default function CountUp({ value, duration = 900, formatter }: Props) {
  const [display, setDisplay] = useState(value)
  const ref = useRef<HTMLSpanElement>(null)
  const played = useRef(false)

  useEffect(() => {
    setDisplay(value)
    const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    if (reduceMotion) return

    const el = ref.current
    if (!el) return
    const box = el.getBoundingClientRect()
    if (box.top < window.innerHeight && box.bottom > 0) return   // already visible: keep the real number
    setDisplay(0)                                                  // off screen: count up when it appears

    const observer = new IntersectionObserver(entries => {
      entries.forEach(entry => {
        if (entry.isIntersecting && !played.current) {
          played.current = true
          const start = performance.now()
          const tick = (now: number) => {
            const t = Math.min(1, (now - start) / duration)
            const eased = 1 - Math.pow(1 - t, 3)
            setDisplay(Math.round(eased * value))
            if (t < 1) requestAnimationFrame(tick)
          }
          requestAnimationFrame(tick)
        }
      })
    }, { threshold: 0.3 })

    observer.observe(el)
    return () => observer.disconnect()
  }, [value, duration])

  return <span ref={ref}>{formatter ? formatter(display) : display.toLocaleString()}</span>
}
