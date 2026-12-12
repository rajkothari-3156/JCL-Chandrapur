'use client'

// JCL Fantasy: pick 11 players within 100 credits, choose a captain (2x) and vice-captain (1.5x).

import { useCallback, useEffect, useMemo, useState } from 'react'
import Link from 'next/link'
import { LogOut, Search, Trophy, Lock, Check } from 'lucide-react'
import { FanGate, useFan } from '@/components/fans/FanGate'

type Player = { key: string; name: string; role: string | null; team: string | null; credits: number; photoUrl: string | null; points: number | null }
type Data = {
  rules: { size: number; budget: number; maxPerTeam: number }
  lockAt: number | null
  locked: boolean
  opensAfterAuction?: boolean
  players: Player[]
  squad: null | { players: string[]; captain: string; vice: string; savedAt: string }
  leaderboard: { scoring: boolean; teams: number; top: Array<{ rank: number; name: string; points: number }>; me: { rank: number; points: number } | null }
}

const thumb = (url: string | null) => {
  const id = url?.match(/[?&]id=([\w-]+)/)?.[1] || url?.match(/\/d\/([\w-]+)/)?.[1]
  return id ? `https://lh3.googleusercontent.com/d/${id}=w120-h120-c` : null
}
const initials = (n: string) => n.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]).join('').toUpperCase()

export default function FantasyPage() {
  const { fan, setFan, ready, logout } = useFan()
  const [data, setData] = useState<Data | null>(null)
  const [picks, setPicks] = useState<string[]>([])
  const [captain, setCaptain] = useState('')
  const [vice, setVice] = useState('')
  const [tab, setTab] = useState<'pick' | 'team' | 'board'>('pick')
  const [q, setQ] = useState('')
  const [teamFilter, setTeamFilter] = useState('')
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null)
  const [saving, setSaving] = useState(false)

  const load = useCallback(async () => {
    const j: Data = await (await fetch('/api/fantasy', { cache: 'no-store' })).json()
    setData(j)
    if (j.squad) {
      setPicks(j.squad.players)
      setCaptain(j.squad.captain)
      setVice(j.squad.vice)
    }
  }, [])
  useEffect(() => {
    load().catch(() => {})
  }, [load, fan])

  const byKey = useMemo(() => new Map((data?.players || []).map((p) => [p.key, p])), [data])
  const rules = data?.rules || { size: 11, budget: 100, maxPerTeam: 7 }
  const spent = picks.reduce((a, k) => a + (byKey.get(k)?.credits || 0), 0)
  const left = rules.budget - spent
  const teams = useMemo(() => Array.from(new Set((data?.players || []).map((p) => p.team).filter(Boolean))) as string[], [data])
  const perTeam = (t: string | null) => (t ? picks.filter((k) => byKey.get(k)?.team === t).length : 0)
  const locked = !!data?.locked

  const toggle = (p: Player) => {
    setMsg(null)
    if (locked) return
    if (picks.includes(p.key)) {
      setPicks(picks.filter((k) => k !== p.key))
      if (captain === p.key) setCaptain('')
      if (vice === p.key) setVice('')
      return
    }
    if (picks.length >= rules.size) return setMsg({ ok: false, text: `You already have ${rules.size} players — remove one first` })
    if (p.credits > left) return setMsg({ ok: false, text: `Not enough credits for ${p.name} (${left} left)` })
    if (p.team && perTeam(p.team) >= rules.maxPerTeam) return setMsg({ ok: false, text: `Max ${rules.maxPerTeam} players from ${p.team}` })
    setPicks([...picks, p.key])
  }

  const save = async () => {
    setSaving(true)
    setMsg(null)
    try {
      const res = await fetch('/api/fantasy', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ players: picks, captain, vice }) })
      const j = await res.json()
      setMsg(res.ok ? { ok: true, text: 'Team saved! You can change it until teams lock.' } : { ok: false, text: j.error || 'Could not save' })
      if (res.ok) load()
    } catch {
      setMsg({ ok: false, text: 'Network error — try again' })
    } finally {
      setSaving(false)
    }
  }

  const shown = (data?.players || []).filter(
    (p) => (!teamFilter || p.team === teamFilter) && (!q || p.name.toLowerCase().includes(q.toLowerCase()))
  )
  const ready11 = picks.length === rules.size && captain && vice && captain !== vice && left >= 0
  const dirty = !data?.squad || data.squad.captain !== captain || data.squad.vice !== vice || [...data.squad.players].sort().join() !== [...picks].sort().join()

  return (
    <main className="min-h-screen bg-ink px-4 pb-28 pt-6 text-fg">
      <div className="mx-auto max-w-xl space-y-4">
        <header className="flex items-center justify-between">
          <div>
            <div className="text-xs uppercase tracking-[0.3em] text-gold">JCL 2026</div>
            <h1 className="font-display text-5xl tracking-display">Fantasy</h1>
          </div>
          {fan && (
            <button onClick={logout} className="flex items-center gap-1 text-sm text-muted hover:text-fg">
              {fan.name} <LogOut className="h-4 w-4" />
            </button>
          )}
        </header>

        {!ready ? null : !fan ? (
          <>
            <div className="card space-y-2 text-sm text-muted">
              <p className="text-fg">Build your dream JCL team for the whole season.</p>
              <ul className="list-inside list-disc space-y-1">
                <li>Pick {rules.size} players within {rules.budget} credits</li>
                <li>Captain scores 2x, vice-captain 1.5x</li>
                <li>Points come from real CricHeroes match stats</li>
              </ul>
            </div>
            <FanGate onFan={setFan} title="Play Fantasy" />
          </>
        ) : !data ? (
          <div className="card text-muted">Loading players…</div>
        ) : data.opensAfterAuction ? (
          <div className="card space-y-2 text-center">
            <Lock className="mx-auto h-8 w-8 text-gold" />
            <div className="font-display text-3xl">Opens after the auction</div>
            <p className="text-sm text-muted">Fantasy teams are picked from the final squads. Come back once the last player is sold.</p>
          </div>
        ) : (
          <>
            <LockBanner lockAt={data.lockAt} locked={locked} />

            <div className="grid grid-cols-3 rounded-lg bg-surface-2 p-1 text-sm font-semibold">
              {([
                ['pick', 'Pick players'],
                ['team', `My team (${picks.length})`],
                ['board', 'Leaderboard'],
              ] as const).map(([k, label]) => (
                <button key={k} onClick={() => setTab(k)} className={`rounded-md py-2 ${tab === k ? 'bg-gold text-ink' : 'text-muted hover:text-fg'}`}>
                  {label}
                </button>
              ))}
            </div>

            {tab === 'pick' && (
              <section className="space-y-3">
                <div className="flex gap-2">
                  <label className="flex flex-1 items-center gap-2 rounded-lg border border-line bg-surface-2 px-3">
                    <Search className="h-4 w-4 text-muted" />
                    <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search players" className="w-full bg-transparent py-2 focus:outline-none" />
                  </label>
                  {teams.length > 0 && (
                    <select value={teamFilter} onChange={(e) => setTeamFilter(e.target.value)} className="rounded-lg border border-line bg-surface-2 px-2 text-sm">
                      <option value="">All teams</option>
                      {teams.map((t) => (
                        <option key={t}>{t}</option>
                      ))}
                    </select>
                  )}
                </div>
                {teams.length === 0 && <p className="text-xs text-muted">Teams appear after the auction. You can pick now and adjust later.</p>}
                <ul className="space-y-2">
                  {shown.map((p) => {
                    const on = picks.includes(p.key)
                    return (
                      <li key={p.key}>
                        <button
                          onClick={() => toggle(p)}
                          disabled={locked}
                          className={`flex w-full items-center gap-3 rounded-xl border p-2 text-left ${on ? 'border-gold bg-gold/10' : 'border-line bg-surface'} disabled:opacity-70`}
                        >
                          <Avatar p={p} />
                          <div className="min-w-0 flex-1">
                            <div className="truncate font-semibold">{p.name}</div>
                            <div className="truncate text-xs text-muted">{[p.role, p.team].filter(Boolean).join(' · ') || '—'}</div>
                          </div>
                          {p.points !== null && <div className="text-right text-xs text-muted"><b className="text-fg">{p.points}</b> pts</div>}
                          <div className="w-12 text-right font-display text-2xl text-gold">{p.credits}</div>
                          <div className={`grid h-7 w-7 place-items-center rounded-full border ${on ? 'border-gold bg-gold text-ink' : 'border-line'}`}>{on && <Check className="h-4 w-4" />}</div>
                        </button>
                      </li>
                    )
                  })}
                </ul>
              </section>
            )}

            {tab === 'team' && (
              <section className="space-y-2">
                {picks.length === 0 && <div className="card text-sm text-muted">No players yet — go to “Pick players”.</div>}
                {picks.length > 0 && <p className="text-xs text-muted">Tap C for captain (2x points) and VC for vice-captain (1.5x).</p>}
                {picks.map((k) => {
                  const p = byKey.get(k)
                  if (!p) return null
                  return (
                    <div key={k} className="flex items-center gap-3 rounded-xl border border-line bg-surface p-2">
                      <Avatar p={p} />
                      <div className="min-w-0 flex-1">
                        <div className="truncate font-semibold">{p.name}</div>
                        <div className="truncate text-xs text-muted">{[p.team, `${p.credits} cr`].filter(Boolean).join(' · ')}</div>
                      </div>
                      {(['C', 'VC'] as const).map((r) => {
                        const on = r === 'C' ? captain === k : vice === k
                        return (
                          <button
                            key={r}
                            disabled={locked}
                            onClick={() => {
                              if (r === 'C') {
                                setCaptain(k)
                                if (vice === k) setVice('')
                              } else {
                                setVice(k)
                                if (captain === k) setCaptain('')
                              }
                            }}
                            className={`h-9 w-11 rounded-full border text-sm font-bold ${on ? 'border-gold bg-gold text-ink' : 'border-line text-muted'}`}
                          >
                            {r}
                          </button>
                        )
                      })}
                      {!locked && (
                        <button onClick={() => toggle(p)} className="px-1 text-xl text-muted hover:text-red-400" aria-label={`Remove ${p.name}`}>
                          ×
                        </button>
                      )}
                    </div>
                  )
                })}
              </section>
            )}

            {tab === 'board' && (
              <section className="card">
                <div className="mb-3 flex items-center justify-between">
                  <div className="flex items-center gap-2 font-display text-3xl">
                    <Trophy className="h-6 w-6 text-gold" /> Leaderboard
                  </div>
                  {data.leaderboard.me && data.leaderboard.scoring && (
                    <div className="text-sm">
                      You: <b className="text-gold">#{data.leaderboard.me.rank}</b> · {data.leaderboard.me.points} pts
                    </div>
                  )}
                </div>
                {data.leaderboard.scoring ? (
                  <ol className="space-y-1">
                    {data.leaderboard.top.map((r) => (
                      <li key={`${r.rank}-${r.name}`} className="flex justify-between rounded-md px-2 py-1.5 odd:bg-surface-2">
                        <span>
                          <span className="mr-2 inline-block w-6 text-muted">{r.rank}</span>
                          {r.name}
                        </span>
                        <b className="text-gold">{r.points}</b>
                      </li>
                    ))}
                  </ol>
                ) : (
                  <p className="text-sm text-muted">
                    {data.leaderboard.teams} {data.leaderboard.teams === 1 ? 'team has' : 'teams have'} entered. Points start when the first match is played.
                  </p>
                )}
              </section>
            )}

            {msg && <div className={`rounded-md px-3 py-2 text-sm ${msg.ok ? 'bg-green-500/15 text-green-300' : 'bg-red-500/15 text-red-300'}`}>{msg.text}</div>}

            <Link href="/play" className="block text-center text-sm text-muted hover:text-fg">
              ← Auction prediction game
            </Link>
          </>
        )}
      </div>

      {fan && data && !locked && (
        <div className="fixed inset-x-0 bottom-0 border-t border-line bg-ink/95 px-4 py-3 backdrop-blur">
          <div className="mx-auto flex max-w-xl items-center gap-3">
            <div className="flex-1 text-sm">
              <div>
                <b className="text-fg">{picks.length}</b>/{rules.size} players · <b className={left < 0 ? 'text-red-400' : 'text-gold'}>{left}</b> credits left
              </div>
              <div className="text-xs text-muted">
                {picks.length < rules.size ? `Pick ${rules.size - picks.length} more` : !captain || !vice ? 'Choose C and VC in “My team”' : dirty ? 'Ready to save' : 'Saved ✓'}
              </div>
            </div>
            <button
              onClick={() => (ready11 ? save() : setTab(picks.length < rules.size ? 'pick' : 'team'))}
              disabled={saving || (!!ready11 && !dirty)}
              className="rounded-lg bg-gold px-5 py-3 font-bold text-ink hover:bg-gold-soft disabled:opacity-50"
            >
              {saving ? 'Saving…' : ready11 ? (dirty ? 'Save team' : 'Saved') : 'Continue'}
            </button>
          </div>
        </div>
      )}
    </main>
  )
}

function Avatar({ p }: { p: Player }) {
  const src = thumb(p.photoUrl)
  const [bad, setBad] = useState(false)
  return src && !bad ? (
    // eslint-disable-next-line @next/next/no-img-element
    <img src={src} alt="" onError={() => setBad(true)} className="h-11 w-11 shrink-0 rounded-full object-cover" />
  ) : (
    <div className="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-surface-2 text-sm font-bold text-muted">{initials(p.name)}</div>
  )
}

function LockBanner({ lockAt, locked }: { lockAt: number | null; locked: boolean }) {
  const [now, setNow] = useState(Date.now())
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 30_000)
    return () => clearInterval(id)
  }, [])
  if (locked)
    return (
      <div className="flex items-center gap-2 rounded-lg bg-surface-2 px-3 py-2 text-sm">
        <Lock className="h-4 w-4 text-gold" /> Teams are locked. Follow your points on the leaderboard.
      </div>
    )
  if (!lockAt) return null
  const ms = lockAt - now
  const d = Math.floor(ms / 86400000)
  const h = Math.floor((ms % 86400000) / 3600000)
  const m = Math.floor((ms % 3600000) / 60000)
  return (
    <div className="flex items-center gap-2 rounded-lg bg-surface-2 px-3 py-2 text-sm">
      <Lock className="h-4 w-4 text-muted" /> Teams lock in{' '}
      <b className="text-gold">{d > 0 ? `${d}d ${h}h` : `${h}h ${m}m`}</b>
      <span className="text-muted">({new Date(lockAt).toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' })})</span>
    </div>
  )
}
