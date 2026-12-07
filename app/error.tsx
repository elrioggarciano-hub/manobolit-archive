'use client'

import { startTransition, useEffect } from 'react'
import { useRouter } from 'next/navigation'

// Shown when a page fails while loading its data on the server (for example, when the database cannot be
// reached). Without it, the visitor saw a blank error page. The error itself is logged, never shown.
export default function PageError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  const router = useRouter()
  useEffect(() => {
    console.error(error)
  }, [error])

  return (
    <main role="alert" style={{ maxWidth: '640px', margin: '120px auto', padding: '0 24px', color: 'var(--text-primary)' }}>
      <h1 style={{ fontSize: '24px', margin: '0 0 10px' }}>This page could not be loaded</h1>
      <p style={{ fontSize: '15px', lineHeight: 1.6, color: 'var(--text-secondary)', margin: '0 0 20px' }}>
        The archive database did not answer in time. No changes were made. Please try again in a moment.
      </p>
      <button
        type="button"
        onClick={() => startTransition(() => { router.refresh(); reset() })}
        style={{ padding: '10px 18px', borderRadius: '8px', border: 'none', background: 'var(--primary-red, #8F000D)', color: '#fff', fontWeight: 700, cursor: 'pointer' }}
      >
        Try again
      </button>
      {error.digest && <p style={{ fontSize: '12px', color: 'var(--text-secondary)', marginTop: '16px' }}>Reference: {error.digest}</p>}
    </main>
  )
}
