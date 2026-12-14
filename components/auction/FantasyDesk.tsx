'use client'

// Desk panel for JCL Fantasy scoring: the CricHeroes tournament to read, match status, and placing
// CricHeroes players the site couldn't match to a JCL player.
import React, { useCallback, useEffect, useState } from 'react'

type Report = {
  tournament: string | null
  extra: string[]
  scannedAt: number
  error: string | null
  matches: Array<{ id: string; title: string; status: string; summary: string; fetchedAt: number; error: string | null; players: number }>
  unmatched: Array<{ ref: string; name: string; team: string; points: number }>
  pool: Array<{ key: string; name: string; team: string }>
}

export default function FantasyDesk() {
  const [r, setR] = useState<Report | null>(null)
  const [link, setLink] = useState('')
  const [matchLink, setMatchLink] = useState('')
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')

  const load = useCallback(async () => {
    const res = await fetch('/api/fantasy/admin', { cache: 'no-store' })
    if (res.ok) setR(await res.json())
  }, [])
  useEffect(() => {
    load().catch(() => {})
  }, [load])

  const act = async (body: Record<string, unknown>) => {
    setBusy(true)
    setErr('')
    try {
      const res = await fetch('/api/fantasy/admin', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
      const j = await res.json()
      if (!res.ok) setErr(j.error || 'Failed')
      else setR(j)
      return res.ok
    } finally {
      setBusy(false)
    }
  }

  const when = (t: number) => (t ? new Date(t).toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit' }) : '—')

  return (
    <div className="mt-6 rounded-lg border border-line bg-surface-2 p-4 text-sm">
      <div className="font-display text-2xl tracking-display text-fg">Fantasy · live points</div>
      <p className="mt-1 text-muted">
        Paste the JCL 2026 tournament link from CricHeroes. The site reads every live and finished match from it about once a minute and
        updates fantasy points. Squads lock when the first match starts.
      </p>

      <form className="mt-3 flex flex-wrap gap-2" onSubmit={async (e) => { e.preventDefault(); if (await act({ action: 'setTournament', link })) setLink('') }}>
        <input value={link} onChange={(e) => setLink(e.target.value)} placeholder="https://cricheroes.com/tournament/…" className="min-w-0 flex-1 rounded-md border border-line bg-surface px-2 py-1 text-fg" />
        <button disabled={busy || !link.trim()} className="btn-primary text-xs">Save tournament</button>
      </form>
      <div className="mt-1 text-xs text-muted">
        Tournament: <b className="text-fg">{r?.tournament || 'not set'}</b>
        {r?.tournament && (
          <button type="button" className="ml-2 underline" onClick={() => act({ action: 'setTournament', link: '' })}>
            clear
          </button>
        )}
        {' · '}last checked {when(r?.scannedAt || 0)}
        <button type="button" disabled={busy} className="ml-2 text-gold underline" onClick={() => act({ action: 'refresh' })}>
          {busy ? 'Working…' : 'Refresh now'}
        </button>
      </div>

      <form className="mt-3 flex flex-wrap gap-2" onSubmit={async (e) => { e.preventDefault(); if (await act({ action: 'addMatch', link: matchLink })) setMatchLink('') }}>
        <input value={matchLink} onChange={(e) => setMatchLink(e.target.value)} placeholder="Or add one match: https://cricheroes.com/scorecard/…" className="min-w-0 flex-1 rounded-md border border-line bg-surface px-2 py-1 text-fg" />
        <button disabled={busy || !matchLink.trim()} className="btn-secondary text-xs">Add match</button>
      </form>

      {(err || r?.error) && <div className="mt-2 rounded bg-red-500/15 px-2 py-1 text-red-300">{err || r?.error}</div>}

      {r && r.matches.length > 0 && (
        <div className="mt-3 space-y-1">
          {r.matches.map((m) => (
            <div key={m.id} className="flex flex-wrap items-center gap-2 rounded border border-line bg-surface px-2 py-1">
              <span className={`rounded px-1.5 text-xs font-bold ${m.status === 'live' ? 'bg-red-500 text-white' : m.status === 'past' ? 'bg-brand/30 text-brand-soft' : 'bg-white/10 text-muted'}`}>{m.status.toUpperCase()}</span>
              <b className="text-fg">{m.title}</b>
              <span className="text-xs text-muted">{m.summary}</span>
              <span className="ml-auto text-xs text-muted">{m.players} players · {when(m.fetchedAt)}</span>
              {m.error && <span className="w-full text-xs text-red-300">{m.error}</span>}
              {r.extra.includes(m.id) && (
                <button type="button" className="text-xs text-muted underline" onClick={() => act({ action: 'removeMatch', id: m.id })}>
                  remove
                </button>
              )}
            </div>
          ))}
        </div>
      )}

      {r && r.unmatched.length > 0 && (
        <div className="mt-4">
          <div className="font-semibold text-fg">CricHeroes players not matched yet ({r.unmatched.length})</div>
          <p className="text-xs text-muted">Pick who they are so their points count. Choose “Not a JCL player” for guests.</p>
          <div className="mt-2 space-y-1">
            {r.unmatched.map((u) => (
              <div key={u.ref} className="flex flex-wrap items-center gap-2">
                <span className="w-48 truncate text-fg">{u.name}</span>
                <span className="w-36 truncate text-xs text-muted">{u.team} · {u.points} pts</span>
                <select
                  defaultValue=""
                  disabled={busy}
                  onChange={(e) => e.target.value && act({ action: 'map', ref: u.ref, key: e.target.value === '-' ? '' : e.target.value })}
                  className="rounded-md border border-line bg-surface px-2 py-1 text-fg"
                >
                  <option value="">Who is this?</option>
                  <option value="-">Not a JCL player</option>
                  {r.pool.map((p) => (
                    <option key={p.key} value={p.key}>
                      {p.name} ({p.team})
                    </option>
                  ))}
                </select>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  )
}
