'use client'

// JCL Fantasy, Dream11-style: 11 players, 11,000 points, slots by base player / auction price,
// at least 3 players aged 35+, captain 2x and vice-captain 1.5x, live points from CricHeroes.

import { useCallback, useEffect, useMemo, useState } from 'react'
import Link from 'next/link'
import { LogOut, Trophy, Lock, Check, Plus, ChevronDown } from 'lucide-react'
import { FanGate, useFan } from '@/components/fans/FanGate'
import TeamLogo from '@/components/TeamLogo'
import { PresentedBy } from '@/components/TitleSponsor'

type SlotId = 'base' | 'base35' | 'a' | 'b' | 'c' | 'd'
type Player = { key: string; name: string; role: string | null; team: string; photoUrl: string | null; cost: number; slot: SlotId; over35: boolean; points: number | null; games?: Game[] }
type Game = { match: string; points: number; bat: number; bowl: number; field: number; batted: boolean; runs: number; balls: number; fours: number; sixes: number; wickets: number; maidens: number; catches: number; stumpings: number; runOuts: number }
type BoardRow = { id: string; rank: number; name: string; points: number; me: boolean; squad: null | { players: string[]; captain: string; vice: string } }
type Data = {
  open: boolean
  rules: { size: number; budget: number; min35: number }
  slots: Array<{ id: SlotId; label: string; hint: string; count: number }>
  scoringRules: Array<[string, string]>
  lockAt: number | null
  locked: boolean
  players: Player[]
  squad: null | { players: string[]; captain: string; vice: string; savedAt: string }
  matches: Array<{ id: string; title: string; status: string; summary: string }>
  leaderboard: null | { scoring: boolean; teams: number; top: BoardRow[]; me: { rank: number; points: number } | null }
}

const thumb = (url: string | null) => {
  const id = url?.match(/[?&]id=([\w-]+)/)?.[1] || url?.match(/\/d\/([\w-]+)/)?.[1]
  return id ? `https://lh3.googleusercontent.com/d/${id}=w120-h120-c` : null
}
const SHORT: Record<SlotId, string> = { base: 'Base · under 35', base35: 'Base · 35+', a: 'Above 2500', b: '800 – 2500', c: '300 – 700', d: '50 – 200' }
const initials = (n: string) => n.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]).join('').toUpperCase()

/** The Fantasy game. `test` = the practice copy on /fantasy/test (own squads, JCL 2025 points). */
export default function FantasyApp({ test = false }: { test?: boolean }) {
  const api = test ? '/api/fantasy?test=1' : '/api/fantasy'
  const { fan, setFan, ready, logout } = useFan()
  const [data, setData] = useState<Data | null>(null)
  const [picks, setPicks] = useState<string[]>([])
  const [captain, setCaptain] = useState('')
  const [vice, setVice] = useState('')
  const [tab, setTab] = useState<'pick' | 'team' | 'board' | 'rules'>('pick')
  const [board, setBoard] = useState<'fans' | 'players'>('fans')
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null)
  const [saving, setSaving] = useState(false)
  const [loadedSquad, setLoadedSquad] = useState(false)
  const [slotTab, setSlotTab] = useState<SlotId>('base')

  const load = useCallback(async () => {
    const j: Data = await (await fetch(api, { cache: 'no-store' })).json()
    setData(j)
    return j
  }, [api])
  useEffect(() => {
    setLoadedSquad(false)
    load().catch(() => {})
    const t = setInterval(() => load().catch(() => {}), 60_000) // live points
    return () => clearInterval(t)
  }, [load, fan])
  // Take the saved squad once per login; later polls must not wipe unsaved picks.
  useEffect(() => {
    if (!data || loadedSquad || !fan) return
    if (data.squad) {
      setPicks(data.squad.players)
      setCaptain(data.squad.captain)
      setVice(data.squad.vice)
      setTab('team')
    }
    setLoadedSquad(true)
  }, [data, fan, loadedSquad])

  const players = useMemo(() => data?.players || [], [data])
  const byKey = useMemo(() => new Map(players.map((p) => [p.key, p])), [players])
  const rules = data?.rules || { size: 11, budget: 11000, min35: 3 }
  const slots = data?.slots || []
  const mine = picks.map((k) => byKey.get(k)).filter(Boolean) as Player[]
  const spent = mine.reduce((a, p) => a + p.cost, 0)
  const left = rules.budget - spent
  const old = mine.filter((p) => p.over35).length
  const inSlot = (s: SlotId) => mine.filter((p) => p.slot === s).length
  const locked = !!data?.locked
  const scoringOn = !!data?.leaderboard?.scoring

  // Open on the first range that has players and still needs picks (once, when players first arrive).
  const [slotChosen, setSlotChosen] = useState(false)
  useEffect(() => {
    if (slotChosen || players.length === 0 || slots.length === 0) return
    const first = slots.find((s) => inSlot(s.id) < s.count && players.some((p) => p.slot === s.id)) || slots.find((s) => players.some((p) => p.slot === s.id))
    if (first) setSlotTab(first.id)
    setSlotChosen(true)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [players, slots, slotChosen])

  // A player can leave the list after a team was saved (an auction correction). Drop them so the slot can be filled again.
  useEffect(() => {
    if (!players.length || !picks.some((k) => !byKey.has(k))) return
    setPicks(picks.filter((k) => byKey.has(k)))
    if (captain && !byKey.has(captain)) setCaptain('')
    if (vice && !byKey.has(vice)) setVice('')
    setMsg({ ok: false, text: 'A player in your team is no longer available. Pick a replacement and save again.' })
  }, [players, byKey, picks, captain, vice])

  /** The fewest points needed to fill every open place except one in `except`. */
  const reserve = (except: SlotId) =>
    slots.reduce((sum, s) => {
      const open = s.count - inSlot(s.id) - (s.id === except ? 1 : 0)
      if (open <= 0) return sum
      const costs = players.filter((p) => p.slot === s.id && !picks.includes(p.key)).map((p) => p.cost).sort((a, b) => a - b)
      return sum + costs.slice(0, open).reduce((a, c) => a + c, 0)
    }, 0)

  const toggle = (p: Player) => {
    setMsg(null)
    if (locked) return
    if (picks.includes(p.key)) {
      setPicks(picks.filter((k) => k !== p.key))
      if (captain === p.key) setCaptain('')
      if (vice === p.key) setVice('')
      return
    }
    const s = slots.find((x) => x.id === p.slot)
    if (s && inSlot(p.slot) >= s.count) return setMsg({ ok: false, text: `“${s.label}” is full — remove one there first` })
    if (p.cost > left) return setMsg({ ok: false, text: `${p.name} costs ${p.cost} and you have ${left} left. Pick someone cheaper, or remove a costly player first.` })
    const keep = reserve(p.slot)
    if (p.cost > left - keep) return setMsg({ ok: false, text: `${p.name} costs ${p.cost}, but you need at least ${keep} for your other places. You can spend up to ${Math.max(0, left - keep)} here.` })
    setPicks([...picks, p.key])
    if (s && inSlot(p.slot) + 1 >= s.count) {
      const at = slots.findIndex((x) => x.id === p.slot)
      const next = [...slots.slice(at + 1), ...slots.slice(0, at)].find((x) => inSlot(x.id) < x.count)
      if (next) setSlotTab(next.id)
    }
  }

  const save = async () => {
    setSaving(true)
    setMsg(null)
    try {
      const res = await fetch(api, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ players: picks, captain, vice }) })
      const j = await res.json()
      setMsg(res.ok ? { ok: true, text: 'Team saved! You can change it until 25 Dec, 6 PM.' } : { ok: false, text: j.error || 'Could not save' })
      if (res.ok) load()
    } catch {
      setMsg({ ok: false, text: 'Network error — try again' })
    } finally {
      setSaving(false)
    }
  }

  const full = picks.length === rules.size && slots.every((s) => inSlot(s.id) === s.count)
  const ready11 = full && left >= 0 && old >= rules.min35 && captain && vice && captain !== vice
  const dirty = !data?.squad || data.squad.captain !== captain || data.squad.vice !== vice || [...data.squad.players].sort().join() !== [...picks].sort().join()
  const nextStep = !full
    ? `Pick ${rules.size - picks.length} more`
    : old < rules.min35
      ? `Need ${rules.min35 - old} more player${rules.min35 - old === 1 ? '' : 's'} aged 35+`
      : left < 0
        ? 'Over budget'
        : !captain || !vice
          ? 'Choose C and VC in “My team”'
          : dirty
            ? 'Ready to save'
            : 'Saved ✓'

  return (
    <main className="min-h-screen bg-ink px-4 pb-28 pt-6 text-fg">
      <div className="mx-auto max-w-xl space-y-4">
        <header className="flex items-center justify-between">
          <div>
            <div className="text-xs uppercase tracking-[0.3em] text-gold">JCL 2026</div>
            <h1 className="font-display text-5xl tracking-display">Fantasy{test && <span className="text-gold"> · Test</span>}</h1>
            <PresentedBy size={34} className="mt-2" />
          </div>
          {fan && (
            <button onClick={logout} className="flex items-center gap-1 text-sm text-muted hover:text-fg">
              {fan.name} <LogOut className="h-4 w-4" />
            </button>
          )}
        </header>

        {test && (
          <div className="rounded-lg border border-gold/60 bg-gold/10 px-3 py-2 text-sm">
            <b className="text-gold">Practice mode.</b> Prices are made up from each player&apos;s fair price and points come from last year&apos;s (JCL 2025) matches.
            Teams saved here don&apos;t count in the real game. Log in with your /play name and PIN.{' '}
            <Link href="/fantasy" className="underline">Real Fantasy →</Link>
          </div>
        )}

        {!data || !ready ? (
          <div className="card text-muted">Loading…</div>
        ) : !data.open ? (
          <>
            <div className="card space-y-2 text-center">
              <Lock className="mx-auto h-8 w-8 text-gold" />
              <div className="font-display text-3xl">Opens when the auction begins</div>
              <p className="text-sm text-muted">Read the rules now and plan your team. Picking starts as soon as the first players go under the hammer.</p>
            </div>
            <Rules data={data} />
          </>
        ) : !fan ? (
          <>
            <Rules data={data} />
            <FanGate onFan={setFan} title="Play Fantasy" />
          </>
        ) : (
          <>
            {!test && <LockBanner lockAt={data.lockAt} locked={locked} />}
            {data.matches.length > 0 && <MatchStrip matches={data.matches} />}

            <div className="grid grid-cols-4 rounded-lg bg-surface-2 p-1 text-sm font-semibold">
              {([
                ['pick', 'Pick'],
                ['team', 'My team'],
                ['board', 'Leaderboard'],
                ['rules', 'Rules'],
              ] as const).map(([k, label]) => (
                <button key={k} onClick={() => setTab(k)} className={`rounded-md py-2 ${tab === k ? 'bg-gold text-ink' : 'text-muted hover:text-fg'}`}>
                  {label}
                </button>
              ))}
            </div>

            {(tab === 'pick' || tab === 'team') && (
              <div className="grid grid-cols-3 gap-2 text-center">
                <Stat label="Players" value={`${picks.length}/${rules.size}`} good={picks.length === rules.size} />
                <Stat label="Points left" value={String(left)} good={left >= 0} bad={left < 0} />
                <Stat label="Aged 35+" value={`${old}/${rules.min35}`} good={old >= rules.min35} />
              </div>
            )}

            {tab === 'pick' && (
              <section className="space-y-4">
                <div className="grid grid-cols-3 gap-1.5">
                  {slots.map((s) => {
                    const n = inSlot(s.id)
                    const on = slotTab === s.id
                    return (
                      <button
                        key={s.id}
                        onClick={() => setSlotTab(s.id)}
                        className={`rounded-lg border px-2 py-1.5 text-center leading-tight ${on ? 'border-gold bg-gold text-ink' : 'border-line bg-surface text-fg'}`}
                      >
                        <div className="text-xs font-semibold">{SHORT[s.id]}</div>
                        <div className={`text-[11px] font-bold ${on ? 'text-ink/70' : n === s.count ? 'text-green-400' : 'text-gold'}`}>
                          {n === s.count ? '✓ ' : ''}
                          {n}/{s.count}
                        </div>
                      </button>
                    )
                  })}
                </div>
                {slots.filter((s) => s.id === slotTab).map((s) => {
                  const list = players.filter((p) => p.slot === s.id)
                  const n = inSlot(s.id)
                  const canSpend = left - reserve(s.id)
                  return (
                    <div key={s.id}>
                      <div className="mb-2 flex items-baseline justify-between">
                        <div>
                          <div className="font-semibold">{s.label}</div>
                          {s.hint && <div className="text-xs text-muted">{s.hint}</div>}
                        </div>
                        <div className={`text-sm font-bold ${n === s.count ? 'text-green-400' : 'text-gold'}`}>
                          {n}/{s.count}
                        </div>
                      </div>
                      {list.length === 0 ? (
                        <div className="rounded-xl border border-dashed border-line p-3 text-sm text-muted">No players here yet — more appear as the auction goes on.</div>
                      ) : (
                        <ul className="space-y-2">
                          {list.map((p) => {
                            const on = picks.includes(p.key)
                            const blocked = !on && (n >= s.count || p.cost > canSpend)
                            return (
                              <li key={p.key}>
                                <button
                                  onClick={() => toggle(p)}
                                  disabled={locked}
                                  className={`flex w-full items-center gap-3 rounded-xl border p-2 text-left transition ${on ? 'border-gold bg-gold/10' : 'border-line bg-surface'} ${blocked ? 'opacity-45' : ''}`}
                                >
                                  <Avatar p={p} />
                                  <div className="min-w-0 flex-1">
                                    <div className="flex items-center gap-1.5 truncate font-semibold">
                                      <span className="truncate">{p.name}</span>
                                      {p.over35 && <span className="shrink-0 rounded bg-gold/20 px-1 text-[10px] font-bold text-gold">35+</span>}
                                    </div>
                                    <div className="flex items-center gap-1 truncate text-xs text-muted">
                                      <TeamLogo name={p.team} size={14} className="rounded" /> {p.team}
                                      {p.points !== null && (
                                        <span>
                                          · <b className="text-fg">{p.points}</b> pts
                                        </span>
                                      )}
                                    </div>
                                  </div>
                                  <div className="text-right font-display text-2xl leading-none text-gold">{p.cost}</div>
                                  <div className={`grid h-7 w-7 shrink-0 place-items-center rounded-full border ${on ? 'border-gold bg-gold text-ink' : 'border-line text-muted'}`}>
                                    {on ? <Check className="h-4 w-4" /> : <Plus className="h-4 w-4" />}
                                  </div>
                                </button>
                              </li>
                            )
                          })}
                        </ul>
                      )}
                    </div>
                  )
                })}
              </section>
            )}

            {tab === 'team' && (
              <section className="space-y-2">
                {mine.length === 0 && <div className="card text-sm text-muted">No players yet — go to “Pick”.</div>}
                {mine.length > 0 && <p className="text-xs text-muted">Tap C for captain (2x points) and VC for vice-captain (1.5x).</p>}
                {scoringOn && data.squad && (
                  <div className="card flex items-center justify-between">
                    <span className="text-muted">Your total</span>
                    <b className="font-display text-4xl text-gold">{data.leaderboard?.me?.points ?? 0}</b>
                  </div>
                )}
                {slots
                  .flatMap((s) => mine.filter((p) => p.slot === s.id))
                  .map((p) => {
                    const mult = captain === p.key ? 2 : vice === p.key ? 1.5 : 1
                    return (
                      <div key={p.key} className="flex items-center gap-3 rounded-xl border border-line bg-surface p-2">
                        <Avatar p={p} />
                        <div className="min-w-0 flex-1">
                          <div className="truncate font-semibold">{p.name}</div>
                          <div className="truncate text-xs text-muted">
                            {p.team} · {p.cost}
                            {p.over35 ? ' · 35+' : ''}
                          </div>
                        </div>
                        {p.points !== null && (
                          <div className="w-12 text-right">
                            <div className="font-bold">{Math.round(p.points * mult)}</div>
                            <div className="text-[10px] text-muted">pts</div>
                          </div>
                        )}
                        {(['C', 'VC'] as const).map((r) => {
                          const on = r === 'C' ? captain === p.key : vice === p.key
                          return (
                            <button
                              key={r}
                              disabled={locked}
                              onClick={() => {
                                if (r === 'C') {
                                  setCaptain(p.key)
                                  if (vice === p.key) setVice('')
                                } else {
                                  setVice(p.key)
                                  if (captain === p.key) setCaptain('')
                                }
                              }}
                              className={`h-9 w-10 rounded-full border text-sm font-bold ${on ? 'border-gold bg-gold text-ink' : 'border-line text-muted'}`}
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

            {tab === 'board' && data.leaderboard && (
              <section className="card">
                <div className="mb-3 flex items-center justify-between">
                  <div className="flex items-center gap-2 font-display text-3xl">
                    <Trophy className="h-6 w-6 text-gold" /> Leaderboard
                  </div>
                  {data.leaderboard.me && scoringOn && (
                    <div className="text-sm">
                      You: <b className="text-gold">#{data.leaderboard.me.rank}</b> · {data.leaderboard.me.points} pts
                    </div>
                  )}
                </div>
                {scoringOn && (
                  <div className="mb-3 grid grid-cols-2 rounded-lg bg-surface-2 p-1 text-sm font-semibold">
                    {([['fans', 'Fan teams'], ['players', 'Players']] as const).map(([k, label]) => (
                      <button key={k} type="button" aria-pressed={board === k} onClick={() => setBoard(k)} className={`min-h-[40px] rounded-md ${board === k ? 'bg-gold text-ink' : 'text-muted hover:text-fg'}`}>
                        {label}
                      </button>
                    ))}
                  </div>
                )}
                {scoringOn && board === 'players' ? (
                  <PlayerBoard players={players} matches={data.matches} />
                ) : data.leaderboard.top.length > 0 ? (
                  <Board rows={data.leaderboard.top} byKey={byKey} scoring={scoringOn} />
                ) : (
                  <p className="text-sm text-muted">
                    {data.leaderboard.teams} {data.leaderboard.teams === 1 ? 'team has' : 'teams have'} entered. Points go live when the first match starts.
                  </p>
                )}
                {!locked && !test && <p className="mt-3 text-xs text-muted">Everyone&apos;s teams can be seen here once teams lock.</p>}
              </section>
            )}

            {tab === 'rules' && <Rules data={data} />}

          </>
        )}

        <Link href="/play" className="block text-center text-sm text-muted hover:text-fg">
          ← Auction prediction game
        </Link>
      </div>

      {fan && data?.open && !locked && (
        <div className="fixed inset-x-0 bottom-0 border-t border-line bg-ink/95 px-4 py-3 backdrop-blur">
          {/* In the fixed bar, so it can be seen wherever the player list is scrolled to. */}
          {msg && <div role="status" className={`mx-auto mb-3 max-w-xl rounded-md px-3 py-2 text-sm font-semibold ${msg.ok ? 'bg-green-500/15 text-green-300' : 'bg-red-500/15 text-red-300'}`}>{msg.text}</div>}
          <div className="mx-auto flex max-w-xl items-center gap-3">
            <div className="flex-1 text-sm">
              <div>
                <b className="text-fg">{picks.length}</b>/{rules.size} players · <b className={left < 0 ? 'text-red-400' : 'text-gold'}>{left}</b> points left
              </div>
              <div className="text-xs text-muted">{nextStep}</div>
            </div>
            <button
              onClick={() => (ready11 ? save() : setTab(!full || old < rules.min35 || left < 0 ? 'pick' : 'team'))}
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

function Rules({ data }: { data: Data }) {
  const r = data.rules
  return (
    <section className="card space-y-4 text-sm">
      <div>
        <div className="mb-1 font-display text-2xl">How to build your team</div>
        <ul className="list-inside list-disc space-y-1 text-muted">
          <li>
            Pick <b className="text-fg">{r.size} players</b> with <b className="text-fg">{r.budget.toLocaleString('en-IN')} points</b> — just like a team owner.
          </li>
          <li>A player costs what his team paid at the auction. Base players cost their base fee.</li>
          <li>
            At least <b className="text-fg">{r.min35} players aged 35+</b> (the 35+ base player counts).
          </li>
          <li>
            Choose a <b className="text-fg">captain (2x points)</b> and a <b className="text-fg">vice-captain (1.5x)</b>.
          </li>
          <li>Change your team as often as you like until <b className="text-fg">25 December, 6 PM</b> — then teams lock.</li>
        </ul>
      </div>
      <div>
        <div className="mb-1 font-semibold">Your 11, slot by slot</div>
        <div className="divide-y divide-line rounded-lg border border-line">
          {data.slots.map((s) => (
            <div key={s.id} className="flex items-center justify-between px-3 py-1.5">
              <span>{s.label}</span>
              <b className="text-gold">{s.count}</b>
            </div>
          ))}
        </div>
      </div>
      <div>
        <div className="mb-1 font-semibold">Points (live from CricHeroes)</div>
        <div className="grid grid-cols-1 gap-x-4 gap-y-1 sm:grid-cols-2">
          {data.scoringRules.map(([k, v]) => (
            <div key={k} className="flex justify-between gap-2 border-b border-line/50 py-0.5">
              <span className="text-muted">{k}</span>
              <b>{v}</b>
            </div>
          ))}
        </div>
      </div>
    </section>
  )
}

function Stat({ label, value, good, bad }: { label: string; value: string; good?: boolean; bad?: boolean }) {
  return (
    <div className="rounded-lg bg-surface-2 py-2">
      <div className={`font-display text-2xl leading-none ${bad ? 'text-red-400' : good ? 'text-green-400' : 'text-gold'}`}>{value}</div>
      <div className="text-[11px] uppercase tracking-wider text-muted">{label}</div>
    </div>
  )
}

function MatchStrip({ matches }: { matches: Data['matches'] }) {
  const live = matches.filter((m) => m.status === 'live')
  const shown = live.length ? live : matches.slice(0, 1)
  return (
    <div className="space-y-1">
      {shown.map((m) => (
        <div key={m.id} className="flex items-center gap-2 rounded-lg bg-surface-2 px-3 py-2 text-sm">
          {m.status === 'live' ? <span className="h-2 w-2 shrink-0 animate-pulse rounded-full bg-red-500" /> : <span className="text-xs text-muted">Last</span>}
          <b className="truncate">{m.title}</b>
          <span className="ml-auto truncate text-xs text-muted">{m.status === 'live' ? 'LIVE · points update every minute' : m.summary}</span>
        </div>
      ))}
    </div>
  )
}

const BOARD_FIRST = 25

/** Everyone's rank and points. Tapping a row opens that team underneath it, one at a time. */
function Board({ rows, byKey, scoring }: { rows: BoardRow[]; byKey: Map<string, Player>; scoring: boolean }) {
  const [open, setOpen] = useState<string | null>(null)
  const [all, setAll] = useState(false)
  // Your own row always shows, even when you are below the first 25.
  const shown = all ? rows : rows.filter((r, i) => i < BOARD_FIRST || r.me)
  return (
    <>
      {rows.some((r) => r.squad) && <p className="mb-2 text-xs text-muted">{scoring ? 'Tap a team to see where its points come from.' : 'Tap a name to see the team. Points go live when the first match starts.'}</p>}
      <ol className="space-y-1">
        {shown.map((r) => {
          const on = open === r.id
          const line = (
            <>
              {scoring && <span className="w-7 shrink-0 text-muted">{r.rank}</span>}
              <span className="min-w-0 flex-1 truncate">
                {r.name}
                {r.me && <span className="ml-2 rounded bg-gold/20 px-1 text-[10px] font-bold text-gold">YOU</span>}
              </span>
              {scoring && <b className="shrink-0 text-gold">{r.points}</b>}
            </>
          )
          return (
            <li key={r.id} className={`rounded-md ${on ? 'bg-surface-2 ring-1 ring-gold/60' : r.me ? 'bg-gold/10' : 'odd:bg-surface-2'}`}>
              {r.squad ? (
                <button type="button" onClick={() => setOpen(on ? null : r.id)} aria-expanded={on} className="flex min-h-[44px] w-full items-center gap-2 px-2 text-left">
                  {line}
                  <ChevronDown className={`h-4 w-4 shrink-0 text-muted transition-transform ${on ? 'rotate-180' : ''}`} />
                </button>
              ) : (
                <div className="flex min-h-[44px] items-center gap-2 px-2">{line}</div>
              )}
              {on && r.squad && <Breakdown squad={r.squad} total={r.points} byKey={byKey} scoring={scoring} />}
            </li>
          )
        })}
      </ol>
      {rows.length > BOARD_FIRST && (
        <button type="button" onClick={() => setAll(!all)} className="mt-3 w-full rounded-lg border border-line py-2.5 text-sm font-semibold text-muted hover:text-fg">
          {all ? `Show top ${BOARD_FIRST}` : `Show all ${rows.length} teams`}
        </button>
      )}
    </>
  )
}

const count = (n: number, one: string, many: string) => (n ? `${n} ${n === 1 ? one : many}` : '')

/** "42 runs (28 balls, 3 fours, 2 sixes)", "2 wickets, 1 maiden", "1 catch" — with the points each part earned. */
function partsOf(g: Game): Array<[string, number]> {
  const extra = [count(g.balls, 'ball', 'balls'), count(g.fours, 'four', 'fours'), count(g.sixes, 'six', 'sixes')].filter(Boolean).join(', ')
  const bat = g.batted || g.runs ? `${g.runs} ${g.runs === 1 ? 'run' : 'runs'}${extra ? ` (${extra})` : ''}` : ''
  const bowl = [count(g.wickets, 'wicket', 'wickets'), count(g.maidens, 'maiden', 'maidens')].filter(Boolean).join(', ')
  const field = [count(g.catches, 'catch', 'catches'), count(g.stumpings, 'stumping', 'stumpings'), g.runOuts ? (g.runOuts < 1 ? 'shared run out' : count(g.runOuts, 'run out', 'run outs')) : ''].filter(Boolean).join(', ')
  return ([[bat, g.bat], [bowl, g.bowl], [field, g.field]] as Array<[string, number]>).filter(([text]) => text)
}

/** Every player who has played, best first. Tapping one opens their points match by match. */
function PlayerBoard({ players, matches }: { players: Player[]; matches: Data['matches'] }) {
  const [open, setOpen] = useState<string | null>(null)
  const [team, setTeam] = useState('')
  const [all, setAll] = useState(false)
  const title = new Map(matches.map((m) => [m.id, m.title]))
  let rank = 0
  const ranked = players
    .filter((p) => p.games?.length)
    .sort((a, b) => (b.points || 0) - (a.points || 0) || a.name.localeCompare(b.name))
    .map((p, i, list) => {
      if (i === 0 || p.points !== list[i - 1].points) rank = i + 1
      return { p, rank }
    })
  const teams = Array.from(new Set(ranked.map((r) => r.p.team))).sort()
  const rows = team ? ranked.filter((r) => r.p.team === team) : ranked
  const shown = all || team ? rows : rows.slice(0, BOARD_FIRST)
  return (
    <>
      <select aria-label="Team" value={team} onChange={(e) => setTeam(e.target.value)} className="mb-2 min-h-[44px] w-full rounded-lg border border-line bg-surface-2 px-3 text-base text-fg">
        <option value="">All teams</option>
        {teams.map((t) => <option key={t}>{t}</option>)}
      </select>
      <p className="mb-2 text-xs text-muted">Tap a player to see their points in each match. Captain and vice-captain extras are not included.</p>
      <ol className="space-y-1">
        {shown.map(({ p, rank }) => {
          const on = open === p.key
          return (
            <li key={p.key} className={`rounded-md ${on ? 'bg-surface-2 ring-1 ring-gold/60' : 'odd:bg-surface-2'}`}>
              <button type="button" onClick={() => setOpen(on ? null : p.key)} aria-expanded={on} className="flex min-h-[52px] w-full items-center gap-2 px-2 py-1 text-left">
                <span className="w-7 shrink-0 text-muted">{rank}</span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-semibold">{p.name}</span>
                  <span className="block truncate text-xs text-muted">
                    {p.team} · {count(p.games!.length, 'match', 'matches')}
                  </span>
                </span>
                <b className="shrink-0 text-gold">{p.points}</b>
                <ChevronDown className={`h-4 w-4 shrink-0 text-muted transition-transform ${on ? 'rotate-180' : ''}`} />
              </button>
              {on && (
                <ul className="divide-y divide-line/50 border-t border-line px-2 pb-1">
                  {p.games!.map((g) => {
                    const parts = partsOf(g)
                    return (
                      <li key={g.match} className="py-2 text-sm">
                        <div className="flex justify-between gap-2">
                          <span className="min-w-0 font-semibold">{title.get(g.match) || 'Match'}</span>
                          <b className="shrink-0">{g.points}</b>
                        </div>
                        {parts.map(([text, points]) => (
                          <div key={text} className="flex justify-between gap-2 text-xs text-muted">
                            <span>{text}</span>
                            <span className="shrink-0">{points}</span>
                          </div>
                        ))}
                        {!parts.length && <div className="text-xs text-muted">No runs, wickets or catches</div>}
                      </li>
                    )
                  })}
                </ul>
              )}
            </li>
          )
        })}
      </ol>
      {!team && rows.length > BOARD_FIRST && (
        <button type="button" onClick={() => setAll(!all)} className="mt-3 w-full rounded-lg border border-line py-2.5 text-sm font-semibold text-muted hover:text-fg">
          {all ? `Show top ${BOARD_FIRST}` : `Show all ${rows.length} players`}
        </button>
      )}
    </>
  )
}

/** One team's players, best scorer first, with the captain and vice-captain sums spelled out. */
function Breakdown({ squad, total, byKey, scoring }: { squad: NonNullable<BoardRow['squad']>; total: number; byKey: Map<string, Player>; scoring: boolean }) {
  const list = squad.players
    .map((key) => {
      const p = byKey.get(key)
      const mult = key === squad.captain ? 2 : key === squad.vice ? 1.5 : 1
      const base = p?.points || 0
      return { key, p, mult, base, counted: base * mult }
    })
    .sort((a, b) => b.counted - a.counted || b.mult - a.mult)
  return (
    <div className="border-t border-line px-2 pb-2">
      <ul className="divide-y divide-line/50">
        {list.map(({ key, p, mult, base, counted }) => (
          <li key={key} className="flex items-center gap-2 py-1.5 text-sm">
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-1.5">
                <span className={`truncate ${p ? 'font-semibold' : 'capitalize text-muted'}`}>{p?.name || key}</span>
                {mult > 1 && <span className="shrink-0 rounded-full bg-gold px-1.5 text-[10px] font-bold text-ink">{mult === 2 ? 'C' : 'VC'}</span>}
              </div>
              {p && <div className="truncate text-xs text-muted">{p.team}</div>}
            </div>
            {scoring && (
              <>
                {mult > 1 && <span className="shrink-0 text-xs text-muted">{base} × {mult}</span>}
                <b className={`w-12 shrink-0 text-right ${counted ? '' : 'text-muted'}`}>{counted}</b>
              </>
            )}
          </li>
        ))}
      </ul>
      {scoring && (
        <div className="flex justify-between border-t border-line pt-2 text-sm">
          <span className="text-muted">Total</span>
          <b className="text-gold">{total}</b>
        </div>
      )}
    </div>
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
        <Lock className="h-4 w-4 text-gold" /> Teams are locked. Follow your points live.
      </div>
    )
  if (!lockAt) return <div className="rounded-lg bg-surface-2 px-3 py-2 text-sm text-muted">Teams lock when the first match starts.</div>
  const ms = lockAt - now
  const d = Math.floor(ms / 86400000)
  const h = Math.floor((ms % 86400000) / 3600000)
  const m = Math.floor((ms % 3600000) / 60000)
  return (
    <div className="flex items-center gap-2 rounded-lg bg-surface-2 px-3 py-2 text-sm">
      <Lock className="h-4 w-4 text-muted" /> Teams lock in <b className="text-gold">{d > 0 ? `${d}d ${h}h` : `${h}h ${m}m`}</b>
    </div>
  )
}
