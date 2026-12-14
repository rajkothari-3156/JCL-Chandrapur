'use client'

// Desk panel for JCL Fantasy scoring: upload CricHeroes scorecard PDFs, see matches, and place
// CricHeroes players the site couldn't match to a JCL player.
import React, { useCallback, useEffect, useState } from 'react'

type Report = {
  tournament: string | null
  extra: string[]
  scannedAt: number
  error: string | null
  matches: Array<{ id: string; title: string; status: string; summary: string; fetchedAt: number; error: string | null; players: number; uploaded?: boolean }>
  unmatched: Array<{ ref: string; name: string; team: string; points: number }>
  pool: Array<{ key: string; name: string; team: string }>
}

export default function FantasyDesk() {
  const [r, setR] = useState<Report | null>(null)
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  const [ok, setOk] = useState('')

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
        After each match (or at innings break for a mid-match update), open the match on CricHeroes, tap <b className="text-fg">Download Scorecard</b>, and
        upload that PDF here. Fantasy points update for everyone straight away. Uploading the same match again replaces it.
      </p>

      <label className={`mt-3 inline-flex cursor-pointer items-center gap-2 rounded-lg bg-gold px-4 py-2 font-bold text-ink ${busy ? 'opacity-50' : ''}`}>
        {busy ? 'Reading PDF…' : 'Upload scorecard PDF'}
        <input
          type="file"
          accept="application/pdf,.pdf"
          className="hidden"
          disabled={busy}
          onChange={async (e) => {
            const f = e.target.files?.[0]
            e.target.value = ''
            if (!f) return
            setBusy(true)
            setErr('')
            setOk('')
            try {
              const fd = new FormData()
              fd.append('file', f)
              const res = await fetch('/api/fantasy/admin', { method: 'POST', body: fd })
              const j = await res.json()
              if (!res.ok) setErr(j.error || 'Upload failed')
              else {
                setR(j)
                setOk(`Read ${f.name}`)
              }
            } finally {
              setBusy(false)
            }
          }}
        />
      </label>
      {ok && <span className="ml-3 text-green-400">{ok} ✓</span>}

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
              {(m.uploaded || r.extra.includes(m.id)) && (
                <button type="button" className="text-xs text-muted underline" onClick={() => confirm(`Remove ${m.title}? Its points come off everyone's total.`) && act({ action: 'removeMatch', id: m.id })}>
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
