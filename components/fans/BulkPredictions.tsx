'use client'

// Pre-auction price predictions: one list of every auction player, a price picker per player
// (steps of 100), saved automatically and editable until the first player goes under the hammer.

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { CheckCircle2, Lock, Minus, Plus, Search } from 'lucide-react'

type Player = {
  key: string
  name: string
  age: number | null
  role: string | null
  lastAuction: { year: number; team: string; price: number; retained?: boolean } | null
  runs: number
  wickets: number
  isNew: boolean
  sold: { team: string; price: number } | null
  mine: number | null
  points: number | null
}
type Feed = { locked: boolean; fans: number; savedAt: string | null; players: Player[] }

const STEP = 100
const MIN = 100
const MAX = 10000
const clamp = (n: number) => Math.min(MAX, Math.max(MIN, Math.round(n / STEP) * STEP))
const titleCase = (s: string) => s.toLowerCase().replace(/\b\w/g, (c) => c.toUpperCase())

export function BulkPredictions() {
  const [feed, setFeed] = useState<Feed | null>(null)
  const [prices, setPrices] = useState<Record<string, number>>({})
  const [status, setStatus] = useState<'idle' | 'saving' | 'saved' | 'error'>('idle')
  const [error, setError] = useState('')
  const [q, setQ] = useState('')
  const [onlyMissing, setOnlyMissing] = useState(false)
  const dirty = useRef(false)
  const timer = useRef<ReturnType<typeof setTimeout>>()

  const load = useCallback(async () => {
    const r = await fetch('/api/predict/bulk', { cache: 'no-store' }).then((x) => x.json()).catch(() => null)
    if (!r?.players) return
    setFeed(r)
    // don't overwrite edits that haven't been saved yet
    if (!dirty.current) setPrices(Object.fromEntries(r.players.filter((p: Player) => p.mine).map((p: Player) => [p.key, p.mine as number])))
  }, [])

  useEffect(() => {
    load()
    const id = setInterval(load, 20_000)
    return () => clearInterval(id)
  }, [load])

  const save = useCallback(async (next: Record<string, number>) => {
    setStatus('saving')
    const res = await fetch('/api/predict/bulk', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ prices: next }),
    }).catch(() => null)
    const j = await res?.json().catch(() => ({}))
    if (!res?.ok) {
      setStatus('error')
      setError(j?.error || 'Could not save — check your connection')
      if (res?.status === 409) load()
      return
    }
    dirty.current = false
    setStatus('saved')
  }, [load])

  const setPrice = (key: string, value: number | null) => {
    if (feed?.locked) return
    const next = { ...prices }
    if (value === null) delete next[key]
    else next[key] = clamp(value)
    setPrices(next)
    dirty.current = true
    setStatus('saving')
    clearTimeout(timer.current)
    timer.current = setTimeout(() => save(next), 700)
  }

  const players = feed?.players || []
  const shown = useMemo(() => {
    const term = q.trim().toLowerCase()
    return players.filter((p) => (!term || p.name.toLowerCase().includes(term)) && (!onlyMissing || !prices[p.key]))
  }, [players, q, onlyMissing, prices])
  const done = players.filter((p) => prices[p.key]).length
  const earned = players.reduce((a, p) => a + (p.points || 0), 0)

  if (!feed) return <section className="card text-center text-sm text-muted">Loading players…</section>
  const locked = feed.locked

  return (
    <section className="card space-y-3 border-brand/40">
      <div>
        <div className="text-xs font-bold uppercase tracking-widest text-brand-soft">{locked ? 'Your price predictions' : 'Before the auction'}</div>
        <div className="font-display text-3xl leading-tight">{locked ? 'Predictions locked' : 'Predict every price'}</div>
        <p className="text-sm text-muted">
          {locked
            ? `You predicted ${done} players${earned ? ` and have earned ${earned} points so far` : ''}. Points land as each player is sold.`
            : 'Set the price you think each player will go for. Up to 70 points per player: the closer you are, the more you score. You can change prices until the first player goes under the hammer.'}
        </p>
      </div>

      {!locked && (
        <div className="sticky top-0 z-10 -mx-1 space-y-2 rounded-lg bg-surface/95 px-1 py-2 backdrop-blur">
          <div className="flex items-center justify-between text-sm">
            <span>
              <b className="text-gold">{done}</b> of {players.length} predicted
            </span>
            <span className={`flex items-center gap-1 ${status === 'error' ? 'text-red-300' : 'text-muted'}`}>
              {status === 'saving' && 'Saving…'}
              {status === 'saved' && (
                <>
                  <CheckCircle2 className="h-4 w-4 text-brand-soft" /> Saved
                </>
              )}
              {status === 'error' && error}
              {status === 'idle' && (feed.savedAt ? 'All saved' : 'Changes save automatically')}
            </span>
          </div>
          <div className="h-1.5 overflow-hidden rounded-full bg-surface-2">
            <div className="h-full bg-gold transition-all" style={{ width: `${players.length ? (100 * done) / players.length : 0}%` }} />
          </div>
          <div className="flex gap-2">
            <label className="flex flex-1 items-center gap-2 rounded-md border border-line bg-surface-2 px-2">
              <Search className="h-4 w-4 text-muted" />
              <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search players" className="w-full bg-transparent py-1.5 text-sm outline-none" />
            </label>
            <button
              onClick={() => setOnlyMissing((v) => !v)}
              className={`rounded-md border px-2 text-xs font-semibold ${onlyMissing ? 'border-gold bg-gold/15 text-gold' : 'border-line text-muted'}`}
            >
              Not done
            </button>
          </div>
        </div>
      )}

      <ul className="space-y-1.5">
        {shown.map((p) => {
          const v = prices[p.key]
          const hint = p.lastAuction?.price || 500
          return (
            <li key={p.key} className={`rounded-lg border px-3 py-2 ${v ? 'border-gold/40 bg-gold/5' : 'border-line bg-surface-2'}`}>
              <div className="flex items-center gap-3">
                <div className="min-w-0 flex-1">
                  <div className="truncate font-semibold">{titleCase(p.name)}</div>
                  <div className="truncate text-[11px] text-muted">
                    {[p.age ? `${p.age} yrs` : null, p.role, p.lastAuction ? `${p.lastAuction.year}: ${p.lastAuction.price}` : 'First auction'].filter(Boolean).join(' · ')}
                  </div>
                </div>
                {locked ? (
                  <div className="text-right text-sm">
                    <div>
                      You: <b className="text-gold">{p.mine ?? '—'}</b>
                    </div>
                    {p.sold && (
                      <div className="text-[11px] text-muted">
                        Sold {p.sold.price}
                        {p.points !== null && <b className="ml-1 text-brand-soft">+{p.points}</b>}
                      </div>
                    )}
                  </div>
                ) : v ? (
                  <div className="flex items-center gap-1">
                    <button aria-label="Lower" onClick={() => setPrice(p.key, v - STEP)} className="rounded-md border border-line p-1.5 hover:bg-surface">
                      <Minus className="h-4 w-4" />
                    </button>
                    <input
                      type="number"
                      inputMode="numeric"
                      step={STEP}
                      value={v}
                      onChange={(e) => {
                        dirty.current = true
                        setPrices({ ...prices, [p.key]: Number(e.target.value) || 0 })
                      }}
                      onBlur={(e) => setPrice(p.key, Number(e.target.value) || null)}
                      onWheel={(e) => e.currentTarget.blur()}
                      className="w-16 rounded-md bg-transparent text-center font-display text-2xl text-gold outline-none"
                    />
                    <button aria-label="Raise" onClick={() => setPrice(p.key, v + STEP)} className="rounded-md border border-line p-1.5 hover:bg-surface">
                      <Plus className="h-4 w-4" />
                    </button>
                  </div>
                ) : (
                  <button onClick={() => setPrice(p.key, hint)} className="rounded-md border border-gold/50 px-3 py-1.5 text-sm font-semibold text-gold hover:bg-gold/10">
                    Set price
                  </button>
                )}
              </div>
              {!locked && v ? (
                <div className="mt-1.5 flex gap-1">
                  {[-500, 500, 1000].map((d) => (
                    <button key={d} onClick={() => setPrice(p.key, v + d)} className="flex-1 rounded border border-line py-0.5 text-[11px] text-muted hover:bg-surface">
                      {d > 0 ? `+${d}` : d}
                    </button>
                  ))}
                  <button onClick={() => setPrice(p.key, null)} className="flex-1 rounded border border-line py-0.5 text-[11px] text-muted hover:bg-surface">
                    Clear
                  </button>
                </div>
              ) : null}
            </li>
          )
        })}
        {!shown.length && <li className="py-4 text-center text-sm text-muted">{onlyMissing ? 'All done — every player has a price!' : 'No players match.'}</li>}
      </ul>

      <div className="flex items-center justify-center gap-1 text-xs text-muted">
        <Lock className="h-3.5 w-3.5" /> {locked ? 'Locked when the auction started' : 'Locks automatically when the auction starts'} · {feed.fans} fans playing
      </div>
    </section>
  )
}
