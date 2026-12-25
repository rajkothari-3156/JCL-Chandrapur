'use client'

// Controls for the LED wall at the ground (/match/wall). Used on /match by a logged-in admin.
import React, { useEffect, useState } from 'react'
import { EMPTY_WALL, Wall, WallMode } from '@/lib/wall'

const MODES: { mode: WallMode; label: string }[] = [{ mode: 'live', label: 'Live match' }, { mode: 'banners', label: 'Sponsor banners' }, { mode: 'fantasy', label: 'Fantasy points' }]

export default function WallControls({ admin, onLoggedOut }: { admin: boolean; onLoggedOut: () => void }) {
  const [wall, setWall] = useState<Wall | null>(null)
  const [link, setLink] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    const load = () => fetch('/api/match/wall', { cache: 'no-store' })
      .then((r) => (r.ok ? r.json() : Promise.reject()))
      .then(setWall)
      .catch(() => setError('Could not load the LED wall settings. Refresh the page to try again.'))
    load()
    // Someone else may have switched the wall while this phone was locked.
    const seen = () => { if (document.visibilityState === 'visible') load() }
    document.addEventListener('visibilitychange', seen)
    return () => document.removeEventListener('visibilitychange', seen)
  }, [])

  const send = async (body: Record<string, unknown>) => {
    setBusy(true)
    setError('')
    try {
      const res = await fetch('/api/match/wall', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
      const j = await res.json().catch(() => ({}))
      if (res.status === 401) onLoggedOut()
      if (!res.ok) throw new Error(j?.error || 'Could not save')
      setWall(j)
      return true
    } catch (e: any) {
      setError(`Not saved: ${e?.message || 'network error'}. Please try again.`)
      return false
    } finally {
      setBusy(false)
    }
  }

  const { mode, video } = wall || EMPTY_WALL
  return (
    <div className="card space-y-4">
      <div>
        <h2 className="text-3xl text-fg">LED wall</h2>
        <p className="text-muted">Open the wall page on the computer connected to the LED wall and press F for full screen. Then switch it from here, on any phone.</p>
      </div>
      {error && <div role="alert" className="rounded-lg border border-red-500/50 bg-red-500/10 px-4 py-3 text-fg">{error}</div>}
      {admin ? (
        <>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
            {MODES.map((m) => (
              <button key={m.mode} aria-pressed={!!wall && mode === m.mode} disabled={busy || !wall || (m.mode === 'live' && !video)} onClick={() => send({ action: 'mode', mode: m.mode })}
                className={`min-h-[72px] rounded-lg border-2 px-3 py-3 text-xl font-bold disabled:opacity-40 ${wall && mode === m.mode ? 'border-gold bg-gold text-ink' : 'border-line bg-surface-2 text-fg'}`}>
                {m.label}
                {wall && mode === m.mode && <span className="block text-sm font-semibold">On the wall now</span>}
              </button>
            ))}
          </div>
          <p className="text-sm text-muted">Fantasy points update after you upload the match scorecard on the auction desk.</p>
          <form className="space-y-2" onSubmit={async (e) => { e.preventDefault(); if (await send({ action: 'video', link })) setLink('') }}>
            <label htmlFor="wall-link" className="block text-sm text-muted">{video ? 'New YouTube live link (only if the stream changes)' : 'Paste the YouTube live link first'}</label>
            <div className="flex gap-3">
              <input id="wall-link" className="min-w-0 flex-1 rounded-lg border border-line bg-surface-2 px-3 py-2 text-fg" placeholder="https://youtube.com/live/…" value={link} onChange={(e) => setLink(e.target.value)} />
              <button className="btn-secondary disabled:opacity-40" disabled={busy || !wall || !link.trim()}>Save</button>
            </div>
          </form>
          {video && (
            <p className="text-sm text-muted">
              Video set: <a className="text-brand-soft underline" href={`https://www.youtube.com/watch?v=${video}`} target="_blank" rel="noreferrer">youtube.com/watch?v={video}</a>.{' '}
              If it freezes on the wall, <button className="text-brand-soft underline disabled:opacity-40" disabled={busy} onClick={() => send({ action: 'reload' })}>reload the video</button>.
            </p>
          )}
        </>
      ) : <p className="text-muted">Log in above to switch the wall.</p>}
      <a className="btn-secondary inline-block" href="/match/wall" target="_blank" rel="noreferrer">Open wall page</a>
    </div>
  )
}
