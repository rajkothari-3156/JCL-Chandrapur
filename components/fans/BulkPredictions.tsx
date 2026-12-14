'use client'

// Price predictions: the current auction set (10 players) called all at once — price and team —
// plus every player one card at a time (photo, past JCL seasons, price slider). A player's call can
// be changed until that player goes under the hammer.

import { OPENING_BID, priceDown, priceUp, snapPrice } from '@/lib/auctionRules'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { CheckCircle2, ChevronLeft, ChevronRight, Lock, Minus, Plus } from 'lucide-react'
import TeamLogo from '@/components/TeamLogo'

type Season = {
  year: number
  team: string | null
  matches: number
  runs: number
  highest: number
  strikeRate: number
  sixes: number
  wickets: number
  overs: number
  economy: number
  catches: number
}
type Player = {
  key: string
  name: string
  age: number | null
  role: string | null
  photoUrl: string | null
  seasons: Season[]
  lastAuction: { year: number; team: string; price: number; retained?: boolean } | null
  isNew: boolean
  sold: { team: string; price: number } | null
  mine: number | null
  myTeam: string | null
  locked: boolean
  onBlock: boolean
  points: number | null
}
type SetInfo = { no: number; players: Array<{ key: string; status: 'open' | 'up' | 'sold' | 'unsold' }> }
type Feed = { locked: boolean; started: boolean; fans: number; minToQualify: number; teamPoints: number; teams: string[]; set: SetInfo | null; savedAt: string | null; players: Player[] }

const STEP = 100
const MIN = OPENING_BID
const SLIDER_MAX = 7000 // a little above the richest possible max bid
const clamp = (n: number) => Math.min(SLIDER_MAX, Math.max(MIN, snapPrice(n)))
const titleCase = (s: string) => s.toLowerCase().replace(/\b\w/g, (c) => c.toUpperCase())
const fmt = (n: number) => n.toLocaleString('en-IN')

/** mode "all": every player, one card at a time (before the auction). mode "set": only the set on auction now. */
export function BulkPredictions({ mode = 'all' }: { mode?: 'all' | 'set' }) {
  const [feed, setFeed] = useState<Feed | null>(null)
  const [prices, setPrices] = useState<Record<string, number>>({})
  const [teams, setTeams] = useState<Record<string, string>>({})
  const [draft, setDraft] = useState<number | null>(null)
  const [idx, setIdx] = useState(0)
  const [status, setStatus] = useState<'idle' | 'saving' | 'saved' | 'error'>('idle')
  const [error, setError] = useState('')
  const [imgOk, setImgOk] = useState(true)
  const pending = useRef(false)
  const started = useRef(false)

  const load = useCallback(async () => {
    const r = await fetch('/api/predict/bulk', { cache: 'no-store' }).then((x) => x.json()).catch(() => null)
    if (!r?.players) return
    setFeed(r)
    const saved: Record<string, number> = Object.fromEntries(r.players.filter((p: Player) => p.mine).map((p: Player) => [p.key, p.mine as number]))
    if (!pending.current) {
      setPrices(saved)
      setTeams(Object.fromEntries(r.players.filter((p: Player) => p.myTeam).map((p: Player) => [p.key, p.myTeam as string])))
    }
    // first visit: open on the first player without a price
    if (!started.current) {
      started.current = true
      const first = r.players.findIndex((p: Player) => !saved[p.key])
      setIdx(first >= 0 ? first : 0)
    }
  }, [])

  useEffect(() => {
    load()
    const id = setInterval(() => !document.hidden && load(), 10_000)
    return () => clearInterval(id)
  }, [load])

  const players = feed?.players || []
  const p = players[idx]
  const saved = p ? prices[p.key] : undefined
  const suggestion = p ? clamp(p.lastAuction?.price || 500) : 500
  const value = draft ?? saved ?? suggestion

  // reset the slider when moving to another player
  useEffect(() => {
    setDraft(null)
    setImgOk(true)
  }, [idx])

  const save = useCallback(
    async (next: Record<string, number>, nextTeams: Record<string, string> = teams) => {
      pending.current = true
      setStatus('saving')
      const res = await fetch('/api/predict/bulk', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ prices: next, teams: nextTeams }),
      }).catch(() => null)
      const j = await res?.json().catch(() => ({}))
      pending.current = false
      if (!res?.ok) {
        setStatus('error')
        setError(j?.error || 'Could not save — check your connection')
        if (res?.status === 409) load()
        return false
      }
      setStatus('saved')
      if (j?.skipped) load() // someone went under the hammer meanwhile
      return true
    },
    [load, teams],
  )

  const go = (i: number) => setIdx(Math.max(0, Math.min(players.length - 1, i)))
  const nextOpen = (from: number, map: Record<string, number>) => {
    for (let k = 1; k <= players.length; k++) {
      const i = (from + k) % players.length
      if (!map[players[i].key]) return i
    }
    return Math.min(from + 1, players.length - 1)
  }

  const lockIn = async () => {
    if (!p || feed?.locked || p.locked) return
    if (saved !== undefined && (draft === null || draft === saved)) return go(nextOpen(idx, prices))
    const next = { ...prices, [p.key]: clamp(value) }
    setPrices(next)
    if (await save(next)) go(nextOpen(idx, next))
  }
  const clear = async () => {
    if (!p || feed?.locked || p.locked) return
    const next = { ...prices }
    delete next[p.key]
    setPrices(next)
    setDraft(null)
    await save(next)
  }

  const done = useMemo(() => players.filter((x) => prices[x.key]).length, [players, prices])
  const earned = players.reduce((a, x) => a + (x.points || 0), 0)

  if (!feed) return <section className="card text-center text-sm text-muted">Loading players…</section>
  if (!p) return null
  const locked = feed.locked || p.locked
  const need = Math.max(0, feed.minToQualify - done)
  const changed = saved !== undefined && draft !== null && draft !== saved

  const byKey = new Map(players.map((x) => [x.key, x]))
  const saveSet = async (calls: Record<string, { price?: number; team?: string }>) => {
    const nextPrices = { ...prices }
    const nextTeams = { ...teams }
    for (const [k, c] of Object.entries(calls)) {
      if (c.price) nextPrices[k] = c.price
      else delete nextPrices[k]
      if (c.team) nextTeams[k] = c.team
      else delete nextTeams[k]
    }
    setPrices(nextPrices)
    setTeams(nextTeams)
    return save(nextPrices, nextTeams)
  }

  if (mode === 'set') {
    if (feed.set && feed.set.players.length > 0)
      return (
        <SetCall
          set={feed.set}
          byKey={byKey}
          prices={prices}
          teams={teams}
          teamNames={feed.teams}
          teamPoints={feed.teamPoints}
          closed={feed.locked}
          saving={status === 'saving'}
          onSave={saveSet}
        />
      )
    return (
      <section className="card space-y-1 text-center">
        <div className="font-display text-3xl">Next set coming up…</div>
        <div className="text-sm text-muted">10 players at a time. Call their prices here as soon as the set is drawn.</div>
      </section>
    )
  }

  return (
    <>
    <section className="card space-y-4 border-brand/40">
      {/* header + progress */}
      <div>
        <div className="text-xs font-bold uppercase tracking-widest text-brand-soft">{feed.set ? 'All players' : 'Your price predictions'}</div>
        <div className="font-display text-3xl leading-tight">{feed.locked ? 'Predictions closed' : 'Predict every price'}</div>
        <div className="mt-2 flex items-center justify-between text-sm">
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
          </span>
        </div>
        <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-surface-2">
          <div className="h-full bg-gold transition-all" style={{ width: `${(100 * done) / players.length}%` }} />
        </div>
        <div className="mt-1 text-xs text-muted">
          {feed.locked
            ? `Points land as each player is sold${earned ? ` — ${earned} earned so far` : ''}.`
            : need
              ? `Predict ${need} more to qualify for the leaderboard (minimum ${feed.minToQualify}).`
              : `✓ You qualify for the leaderboard. Keep going — every player can score up to ${70 + feed.teamPoints} points.`}
        </div>
      </div>

      {/* player card */}
      <div className={`overflow-hidden rounded-xl border ${saved ? 'border-gold/50' : 'border-line'} bg-surface-2`}>
        <div className="flex gap-3 p-3">
          <div className="h-28 w-24 shrink-0 overflow-hidden rounded-lg bg-ink">
            {p.photoUrl && imgOk ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={p.photoUrl} alt="" className="h-full w-full object-cover" referrerPolicy="no-referrer" onError={() => setImgOk(false)} />
            ) : (
              <div className="flex h-full items-center justify-center font-display text-3xl text-muted">
                {titleCase(p.name)
                  .split(' ')
                  .map((w) => w[0])
                  .slice(0, 2)
                  .join('')}
              </div>
            )}
          </div>
          <div className="min-w-0 flex-1">
            <div className="text-[11px] text-muted">
              Player {idx + 1} of {players.length}
            </div>
            <div className="font-display text-3xl leading-none">{titleCase(p.name)}</div>
            <div className="mt-1 text-sm text-muted">{[p.age ? `${p.age} yrs` : null, p.role].filter(Boolean).join(' · ')}</div>
            <div className="mt-2 inline-block rounded-md bg-ink/60 px-2 py-1 text-xs">
              {p.lastAuction ? (
                <>
                  {p.lastAuction.retained ? 'Retained' : 'Sold'} {p.lastAuction.year}: <b className="text-gold">{fmt(p.lastAuction.price)}</b> · <TeamLogo name={p.lastAuction.team} size={18} /> {p.lastAuction.team}
                </>
              ) : (
                <span className="text-brand-soft">First JCL auction</span>
              )}
            </div>
          </div>
        </div>

        {/* past seasons */}
        {p.seasons.length ? (
          <table className="w-full border-t border-line text-center text-xs">
            <thead className="text-[10px] uppercase tracking-wider text-muted">
              <tr>
                <th className="py-1.5 pl-3 text-left font-semibold">Season</th>
                <th className="font-semibold">M</th>
                <th className="font-semibold">Runs</th>
                <th className="font-semibold">SR</th>
                <th className="font-semibold">Wkts</th>
                <th className="font-semibold">Econ</th>
                <th className="pr-3 font-semibold">Ct</th>
              </tr>
            </thead>
            <tbody>
              {p.seasons.map((s) => (
                <tr key={s.year} className="odd:bg-ink/30">
                  <td className="py-1.5 pl-3 text-left">
                    <b>{s.year}</b>
                    {s.team && (
                      <div className="flex max-w-[120px] items-center gap-1 text-[10px] text-muted">
                        <TeamLogo name={s.team} size={16} />
                        <span className="truncate">{titleCase(s.team)}</span>
                      </div>
                    )}
                  </td>
                  <td>{s.matches}</td>
                  <td className="font-semibold text-gold">
                    {s.runs}
                    {s.highest ? <span className="text-[10px] font-normal text-muted"> ({s.highest})</span> : null}
                  </td>
                  <td>{s.strikeRate ? Math.round(s.strikeRate) : '–'}</td>
                  <td className="font-semibold text-gold">{s.wickets}</td>
                  <td>{s.overs ? s.economy.toFixed(1) : '–'}</td>
                  <td className="pr-3">{s.catches}</td>
                </tr>
              ))}
            </tbody>
          </table>
        ) : (
          <div className="border-t border-line px-3 py-2 text-center text-xs text-muted">No JCL matches yet — a fresh face.</div>
        )}

        {/* price */}
        <div className="border-t border-line p-3">
          {locked ? (
            <div className="flex items-center justify-between text-sm">
              <span>
                Your price: <b className="font-display text-2xl text-gold">{p.mine ? fmt(p.mine) : '—'}</b>
                {p.myTeam && <div className="text-xs text-muted">Team: {p.myTeam}</div>}
              </span>
              {p.sold ? (
                <span className="text-right">
                  <span className="inline-flex items-center gap-1.5">
                    <TeamLogo name={p.sold.team} size={22} /> {p.sold.team}
                  </span>
                  <div>Sold for <b>{fmt(p.sold.price)}</b></div>
                  {p.points !== null && <div className="font-display text-xl text-brand-soft">+{p.points} pts</div>}
                </span>
              ) : (
                <span className="text-muted">{p.onBlock ? 'On the block now — locked' : 'Not sold yet'}</span>
              )}
            </div>
          ) : (
            <>
              <div className="flex items-center justify-between">
                <button aria-label="Lower by 100" onClick={() => setDraft(clamp(priceDown(value)))} className="rounded-full border border-line p-2 hover:bg-surface">
                  <Minus className="h-4 w-4" />
                </button>
                <div className="text-center">
                  <div className="font-display text-5xl leading-none text-gold">{fmt(value)}</div>
                  <div className="text-[11px] text-muted">
                    {saved !== undefined && !changed ? '✓ Locked in' : draft === null && saved === undefined ? 'Drag the slider to set your price' : 'Not saved yet'}
                  </div>
                </div>
                <button aria-label="Raise by 100" onClick={() => setDraft(clamp(priceUp(value)))} className="rounded-full border border-line p-2 hover:bg-surface">
                  <Plus className="h-4 w-4" />
                </button>
              </div>
              <input
                type="range"
                min={MIN}
                max={SLIDER_MAX}
                step={MIN}
                value={value}
                onChange={(e) => setDraft(clamp(Number(e.target.value)))}
                aria-label="Predicted price"
                className="mt-3 h-8 w-full cursor-pointer accent-[#FBBF24]"
              />
              <div className="flex justify-between text-[10px] text-muted">
                <span>50</span>
                <span>1,750</span>
                <span>3,500</span>
                <span>5,250</span>
                <span>7,000</span>
              </div>
              {feed.teams.length > 0 && (
                <select
                  value={teams[p.key] || ''}
                  onChange={async (e) => {
                    const next = { ...teams }
                    if (e.target.value) next[p.key] = e.target.value
                    else delete next[p.key]
                    setTeams(next)
                    await save(prices, next)
                  }}
                  aria-label="Which team buys?"
                  className="mt-3 w-full rounded-md border border-line bg-surface px-2 py-2 text-sm"
                >
                  <option value="">Who buys? (optional, +{feed.teamPoints} if right)</option>
                  {feed.teams.map((t) => (
                    <option key={t} value={t}>{t}</option>
                  ))}
                </select>
              )}
              <button
                onClick={lockIn}
                disabled={status === 'saving'}
                className="mt-3 w-full rounded-lg bg-gold py-3 text-lg font-bold text-ink hover:bg-gold-soft disabled:opacity-60"
              >
                {saved !== undefined && !changed ? 'Next player →' : saved !== undefined ? `Update to ${fmt(value)} & next →` : `Lock in ${fmt(value)} & next →`}
              </button>
              {saved !== undefined && (
                <button onClick={clear} className="mt-1 w-full text-center text-xs text-muted underline hover:text-fg">
                  Remove my prediction
                </button>
              )}
            </>
          )}
        </div>
      </div>

      {/* navigation */}
      <div className="flex items-center gap-2">
        <button onClick={() => go(idx - 1)} disabled={idx === 0} className="rounded-md border border-line p-2 disabled:opacity-40" aria-label="Previous player">
          <ChevronLeft className="h-5 w-5" />
        </button>
        <select
          value={idx}
          onChange={(e) => go(Number(e.target.value))}
          className="min-w-0 flex-1 rounded-md border border-line bg-surface-2 px-2 py-2 text-sm"
          aria-label="Jump to player"
        >
          {players.map((x, i) => (
            <option key={x.key} value={i}>
              {prices[x.key] ? '✓ ' : ''}
              {titleCase(x.name)}
              {prices[x.key] ? ` — ${fmt(prices[x.key])}` : ''}
            </option>
          ))}
        </select>
        <button onClick={() => go(idx + 1)} disabled={idx === players.length - 1} className="rounded-md border border-line p-2 disabled:opacity-40" aria-label="Next player">
          <ChevronRight className="h-5 w-5" />
        </button>
      </div>

      <div className="flex items-center justify-center gap-1 text-xs text-muted">
        <Lock className="h-3.5 w-3.5" /> {feed.locked ? 'Predictions are closed' : 'Change any price until the auction starts — then you call 10 at a time'} · {feed.fans} fans playing
      </div>
    </section>
    </>
  )
}

/** Where an untouched slider starts: last auction price, or 500. */
const suggestOf = (p: Player) => clamp(p.lastAuction?.price || 500)

/** The set on the block right now: call price and team for all of them, saved in one go. */
function SetCall(props: {
  set: SetInfo
  byKey: Map<string, Player>
  prices: Record<string, number>
  teams: Record<string, string>
  teamNames: string[]
  teamPoints: number
  closed: boolean
  saving: boolean
  onSave: (calls: Record<string, { price?: number; team?: string }>) => Promise<boolean>
}) {
  const { set, byKey, prices, teams, teamNames, teamPoints, closed, saving, onSave } = props
  const [draft, setDraft] = useState<Record<string, { price?: number; team?: string }>>({})
  const [msg, setMsg] = useState<string | null>(null)
  useEffect(() => {
    setDraft({})
    setMsg(null)
  }, [set.no])

  const rows = set.players.map((sp) => ({ ...sp, p: byKey.get(sp.key) })).filter((r) => r.p)
  const openRows = rows.filter((r) => r.status === 'open' && !r.p!.locked)
  const callOf = (k: string) => ({ price: draft[k] && 'price' in draft[k] ? draft[k].price : prices[k], team: draft[k] && 'team' in draft[k] ? draft[k].team : teams[k] })
  const dirty = openRows.some((r) => {
    const c = callOf(r.key)
    return (c.price || 0) !== (prices[r.key] || 0) || (c.team || '') !== (teams[r.key] || '')
  })
  const called = openRows.filter((r) => callOf(r.key).price).length
  const set1 = (k: string, patch: { price?: number; team?: string }) => setDraft((d) => ({ ...d, [k]: { ...callOf(k), ...d[k], ...patch } }))

  const submit = async () => {
    const calls: Record<string, { price?: number; team?: string }> = {}
    for (const r of openRows) calls[r.key] = callOf(r.key)
    if (await onSave(calls)) {
      setDraft({})
      setMsg(`Saved ${Object.values(calls).filter((c) => c.price || c.team).length} calls for set ${set.no}.`)
    }
  }

  return (
    <section className="card space-y-3 border-gold/50">
      <div>
        <div className="text-xs font-bold uppercase tracking-widest text-gold">On auction now</div>
        <div className="font-display text-4xl leading-tight">Set {set.no} — call them all</div>
        <div className="text-sm text-muted">
          Price (up to 70 pts) and who buys (+{teamPoints}) for each player. Change any call until that player goes under the hammer.
        </div>
      </div>
      <ul className="space-y-2">
        {rows.map(({ key, status, p }) => {
          const player = p!
          const c = callOf(key)
          const lockedRow = closed || status !== 'open' || player.locked
          return (
            <li key={key} className={`rounded-lg border p-2 ${status === 'up' ? 'border-gold bg-gold/10' : 'border-line bg-surface-2'}`}>
              <div className="flex items-center gap-2">
                <div className="min-w-0 flex-1">
                  <div className="truncate font-semibold">{titleCase(player.name)}</div>
                  <div className="truncate text-[11px] text-muted">
                    {[player.role, player.lastAuction ? `${player.lastAuction.retained ? 'Retained' : 'Sold'} ${player.lastAuction.year}: ${fmt(player.lastAuction.price)}` : 'First JCL auction'].filter(Boolean).join(' · ')}
                  </div>
                </div>
                {status === 'up' && <span className="shrink-0 rounded bg-gold px-1.5 py-0.5 text-[10px] font-bold uppercase text-ink">On the block</span>}
              </div>
              {lockedRow ? (
                <div className="mt-1 flex items-center justify-between text-xs">
                  <span className="text-muted">
                    You: <b className="text-gold">{prices[key] ? fmt(prices[key]) : '—'}</b>
                    {teams[key] ? ` · ${teams[key]}` : ''}
                  </span>
                  {player.sold ? (
                    <span className="flex items-center gap-1">
                      <TeamLogo name={player.sold.team} size={16} /> {player.sold.team} · <b>{fmt(player.sold.price)}</b>
                      {player.points !== null && <b className="ml-1 text-brand-soft">+{player.points}</b>}
                    </span>
                  ) : (
                    <span className="text-muted">{status === 'unsold' ? 'Unsold' : status === 'up' ? 'Locked' : 'Closed'}</span>
                  )}
                </div>
              ) : (
                <div className="mt-2 space-y-2">
                  <div className="flex items-center gap-2">
                    <button type="button" aria-label="Lower by 100" onClick={() => set1(key, { price: clamp(priceDown(c.price ?? suggestOf(player))) })} className="shrink-0 rounded-full border border-line p-1.5 hover:bg-surface">
                      <Minus className="h-3.5 w-3.5" />
                    </button>
                    <input
                      type="range"
                      min={MIN}
                      max={SLIDER_MAX}
                      step={MIN}
                      value={c.price ?? suggestOf(player)}
                      onChange={(e) => set1(key, { price: clamp(Number(e.target.value)) })}
                      aria-label={`Price for ${player.name}`}
                      className={`h-7 min-w-0 flex-1 cursor-pointer ${c.price ? 'accent-[#FBBF24]' : 'accent-[#64748B] opacity-70'}`}
                    />
                    <button type="button" aria-label="Raise by 100" onClick={() => set1(key, { price: clamp(priceUp(c.price ?? suggestOf(player))) })} className="shrink-0 rounded-full border border-line p-1.5 hover:bg-surface">
                      <Plus className="h-3.5 w-3.5" />
                    </button>
                    <div className={`w-16 shrink-0 text-right font-display text-2xl leading-none ${c.price ? 'text-gold' : 'text-muted'}`}>{c.price ? fmt(c.price) : '—'}</div>
                  </div>
                  <div className="flex items-center gap-2">
                    <select
                      value={c.team || ''}
                      onChange={(e) => set1(key, { team: e.target.value || undefined })}
                      aria-label={`Team for ${player.name}`}
                      className={`min-w-0 flex-1 rounded-md border bg-surface px-2 py-2 text-sm ${c.team ? 'border-gold/60 text-fg' : 'border-line'}`}
                    >
                      <option value="">Who buys?</option>
                      {teamNames.map((t) => (
                        <option key={t} value={t}>{t}</option>
                      ))}
                    </select>
                    {c.price ? (
                      <button type="button" onClick={() => set1(key, { price: undefined })} className="shrink-0 text-xs text-muted underline hover:text-fg">
                        Clear price
                      </button>
                    ) : (
                      <span className="shrink-0 text-[11px] text-muted">Slide to set a price</span>
                    )}
                  </div>
                </div>
              )}
            </li>
          )
        })}
      </ul>
      {openRows.length > 0 && !closed && (
        <button onClick={submit} disabled={saving || !dirty} className="w-full rounded-lg bg-gold py-3 text-lg font-bold text-ink hover:bg-gold-soft disabled:opacity-50">
          {saving ? 'Saving…' : dirty ? `Save my calls (${called} of ${openRows.length} priced)` : '✓ Calls saved'}
        </button>
      )}
      {msg && !dirty && (
        <div className="flex items-center gap-2 rounded-md bg-brand/15 px-3 py-2 text-sm text-brand-soft">
          <CheckCircle2 className="h-4 w-4" /> {msg}
        </div>
      )}
    </section>
  )
}
