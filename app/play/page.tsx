'use client'

// The crowd's phone screen on auction night: predict who buys each player and for how much.

import { useCallback, useEffect, useMemo, useState } from 'react'
import Link from 'next/link'
import { Trophy, Timer, CheckCircle2, LogOut } from 'lucide-react'
import { FanGate, useFan } from '@/components/fans/FanGate'
import { BulkPredictions } from '@/components/fans/BulkPredictions'
import { PREMIUM_FROM } from '@/lib/playerProfiles'

type Feed = {
  now: number
  round: null | {
    id: string
    player: string
    opensAt: number
    closesAt: number
    count: number
    profile: null | { fullName: string; age: number | null; role: string | null; isNew: boolean; career: { matches: number; runs: number; wickets: number }; lastAuction: { year: number; team: string; price: number; retained?: boolean } | null }
  }
  teams: Array<{ name: string; remaining: number; maxBid?: number }>
  mine: null | { team: string; price: number }
  last: null | { player: string; team: string; price: number; fairPrice: number | null; count: number; mine: number | null; crowd: { teams: Array<{ team: string; pct: number }>; avgPrice: number | null; rightTeam: number } }
  leaderboard: { top: Array<{ rank: number; name: string; points: number }>; me: { rank: number | null; points: number; qualified: boolean; predicted: number; needed: number } | null; players: number; minToQualify: number }
}

export default function PlayPage() {
  const { fan, setFan, ready, logout } = useFan()
  const [feed, setFeed] = useState<Feed | null>(null)
  const [skew, setSkew] = useState(0)
  const [now, setNow] = useState(Date.now())
  const [team, setTeam] = useState('')
  const [price, setPrice] = useState<number>(500)
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null)
  const [roundSeen, setRoundSeen] = useState<string | null>(null)

  const load = useCallback(async () => {
    try {
      const j: Feed = await (await fetch('/api/predict', { cache: 'no-store' })).json()
      setFeed(j)
      setSkew(j.now - Date.now())
    } catch {}
  }, [])

  useEffect(() => {
    load()
    const id = setInterval(() => !document.hidden && load(), 3000)
    const tick = setInterval(() => setNow(Date.now()), 250)
    return () => {
      clearInterval(id)
      clearInterval(tick)
    }
  }, [load, fan])

  // new player → reset the form, prefilled with the analyst's fair price
  useEffect(() => {
    const r = feed?.round
    if (r && r.id !== roundSeen) {
      setRoundSeen(r.id)
      setTeam(feed?.mine?.team || '')
      setPrice(feed?.mine?.price || 500)
      setMsg(null)
    }
  }, [feed, roundSeen])

  const left = feed?.round ? Math.max(0, Math.ceil((feed.round.closesAt - (now + skew)) / 1000)) : 0
  const total = feed?.round ? Math.round((feed.round.closesAt - feed.round.opensAt) / 1000) : 1
  const open = !!feed?.round && left > 0

  const submit = async () => {
    if (!feed?.round) return
    setMsg(null)
    const res = await fetch('/api/predict', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ roundId: feed.round.id, team, price }),
    })
    const j = await res.json().catch(() => ({}))
    setMsg(res.ok ? { ok: true, text: `Locked in: ${team} for ${price}. You can change it until the timer ends.` } : { ok: false, text: j?.error || 'Could not save' })
    load()
  }

  // slider tops out at the richest team's max bid, in steps of 100
  const maxPrice = useMemo(() => Math.floor(Math.max(1000, ...(feed?.teams || []).map((t) => t.maxBid ?? t.remaining)) / 100) * 100, [feed?.teams])

  return (
    <main className="min-h-screen bg-ink px-4 pb-16 pt-6 text-fg">
      <div className="mx-auto max-w-md space-y-5">
        <header className="flex items-center justify-between">
          <div>
            <div className="text-base font-bold uppercase tracking-[0.25em] text-brand-soft sm:text-lg">JCL 2026 · Auction night</div>
            <h1 className="font-display text-5xl leading-none tracking-display">Call the bid</h1>
          </div>
          {fan && (
            <button onClick={logout} className="flex items-center gap-1 text-xs text-muted hover:text-fg" aria-label="Log out">
              {fan.name} <LogOut className="h-4 w-4" />
            </button>
          )}
        </header>

        {!ready ? null : !fan ? (
          <>
            <p className="text-muted">Predict the price — and the team that buys — for every player, before or during the auction. On the night players come up in sets of 10: call the whole set at once, and change any call until that player goes under the hammer. When a player is up you get one more quick call on the team and price. Closer guesses score more points. Predict at least 30 players to make the leaderboard. Top of the leaderboard wins!</p>
            <FanGate onFan={setFan} />
          </>
        ) : (
          <>
            {!feed?.round && <BulkPredictions />}

            {feed?.round ? (
              <section className="card space-y-4 border-gold/40">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <div className="text-xs font-bold uppercase tracking-widest text-muted">Now up</div>
                    <div className="font-display text-4xl leading-tight">{feed.round.profile?.fullName || feed.round.player}</div>
                    <div className="text-sm text-muted">
                      {[feed.round.profile?.role, feed.round.profile?.age ? `${feed.round.profile.age} yrs` : null].filter(Boolean).join(' · ')}
                    </div>
                  </div>
                  <Countdown left={left} total={total} />
                </div>
                {feed.round.profile && (
                  <div className="grid grid-cols-3 gap-2 text-center text-sm">
                    <Mini label="AI fair price" value="🔒" />
                    <Mini label={feed.round.profile.lastAuction ? `${feed.round.profile.lastAuction.retained ? 'Retained' : 'Sold'} ${feed.round.profile.lastAuction.year}` : 'Last sold'} value={feed.round.profile.lastAuction?.price ?? 'New'} />
                    <Mini label="JCL runs / wkts" value={feed.round.profile.isNew ? '—' : `${feed.round.profile.career.runs} / ${feed.round.profile.career.wickets}`} />
                  </div>
                )}

                {open ? (
                  <>
                    <div>
                      <div className="mb-2 text-sm font-semibold text-muted">Who buys?</div>
                      <div className="grid grid-cols-2 gap-2">
                        {feed.teams.map((t) => (
                          <button
                            key={t.name}
                            onClick={() => setTeam(t.name)}
                            className={`rounded-lg border px-3 py-3 text-left text-sm font-semibold transition ${team === t.name ? 'border-gold bg-gold/15 text-gold' : 'border-line bg-surface-2 hover:border-muted'}`}
                          >
                            {t.name}
                            <div className="text-[11px] font-normal text-muted">max bid {t.maxBid ?? t.remaining}</div>
                          </button>
                        ))}
                      </div>
                    </div>
                    <div>
                      <div className="mb-2 flex items-baseline justify-between">
                        <span className="text-sm font-semibold text-muted">For how much?</span>
                        <span className="font-display text-4xl text-gold">{price}</span>
                      </div>
                      <input type="range" min={100} max={maxPrice} step={100} value={price} onChange={(e) => setPrice(Number(e.target.value))} className="w-full accent-[#FBBF24]" />
                      <div className="mt-2 flex gap-2">
                        {[-500, -100, 100, 500].map((d) => (
                          <button key={d} onClick={() => setPrice((p) => Math.min(maxPrice, Math.max(100, p + d)))} className="flex-1 rounded-md border border-line py-1.5 text-sm hover:bg-surface-2">
                            {d > 0 ? `+${d}` : d}
                          </button>
                        ))}
                      </div>
                    </div>
                    <button disabled={!team} onClick={submit} className="w-full rounded-lg bg-gold py-3 text-lg font-bold text-ink hover:bg-gold-soft disabled:opacity-50">
                      {feed.mine ? 'Update my call' : 'Lock it in'}
                    </button>
                  </>
                ) : (
                  <div className="rounded-lg bg-surface-2 p-3 text-center text-sm">
                    {feed.mine ? (
                      <>
                        Calls closed. You said <b className="text-gold">{feed.mine.team}</b> for <b className="text-gold">{feed.mine.price}</b>. Waiting for the hammer…
                      </>
                    ) : (
                      'Calls closed for this player. Get ready for the next one!'
                    )}
                  </div>
                )}
                {msg && <div className={`flex items-start gap-2 rounded-md px-3 py-2 text-sm ${msg.ok ? 'bg-brand/15 text-brand-soft' : 'bg-red-500/15 text-red-300'}`}>{msg.ok && <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />}{msg.text}</div>}
                <div className="text-center text-xs text-muted">{feed.round.count} fans have made their call</div>
              </section>
            ) : (
              <section className="card text-center">
                <Timer className="mx-auto mb-2 h-8 w-8 text-gold" />
                <div className="font-display text-3xl">Waiting for the next player…</div>
                <div className="text-sm text-muted">Keep this page open — it updates by itself.</div>
              </section>
            )}

            {feed?.round && <BulkPredictions />}

            {feed?.last && (
              <section className="card space-y-2">
                <div className="text-xs font-bold uppercase tracking-widest text-muted">Last sale</div>
                <div className="text-lg">
                  <b>{feed.last.player}</b> → <b className="text-brand-soft">{feed.last.team}</b> for <b className="text-gold">{feed.last.price}</b>
                </div>
                {feed.last.fairPrice != null && (
                  <div className="text-sm text-muted">
                    AI fair price was <b className="text-fg">{feed.last.fairPrice}</b>
                    {feed.last.price < feed.last.fairPrice ? ' — a bargain!' : feed.last.price > feed.last.fairPrice ? (feed.last.price < PREMIUM_FROM ? ' — a decent buy.' : ' — paid a premium.') : ' — spot on.'}
                  </div>
                )}
                {feed.last.mine !== null && (
                  <div className="font-display text-3xl text-gold">+{feed.last.mine} points for you</div>
                )}
                {feed.last.count > 0 && (
                  <div className="text-sm text-muted">
                    {feed.last.crowd.rightTeam} of {feed.last.count} fans called the team. Crowd's average price: {feed.last.crowd.avgPrice}.
                  </div>
                )}
              </section>
            )}

            <section className="card">
              <div className="mb-3 flex items-center justify-between">
                <div className="flex items-center gap-2 font-display text-3xl">
                  <Trophy className="h-6 w-6 text-gold" /> Leaderboard
                </div>
                {feed?.leaderboard.me?.rank && (
                  <div className="text-right text-sm">
                    You: <b className="text-gold">#{feed.leaderboard.me.rank}</b> · {feed.leaderboard.me.points} pts
                  </div>
                )}
              </div>
              {feed?.leaderboard.me && !feed.leaderboard.me.qualified && (
                <div className="mb-3 rounded-md bg-gold/10 px-3 py-2 text-sm text-gold-soft">
                  Predict prices for at least <b>{feed.leaderboard.me.needed}</b> players to appear on the leaderboard. You have{' '}
                  <b>{feed.leaderboard.me.predicted}</b> — {feed.leaderboard.me.needed - feed.leaderboard.me.predicted} to go.
                  {feed.leaderboard.me.points > 0 && ` Your ${feed.leaderboard.me.points} points are safe and will count once you qualify.`}
                </div>
              )}
              {feed?.leaderboard.top.length ? (
                <ol className="space-y-1">
                  {feed.leaderboard.top.map((r) => (
                    <li key={r.rank} className="flex justify-between rounded-md px-2 py-1.5 odd:bg-surface-2">
                      <span>
                        <span className="mr-2 inline-block w-6 text-muted">{r.rank}</span>
                        {r.name}
                      </span>
                      <b className="text-gold">{r.points}</b>
                    </li>
                  ))}
                </ol>
              ) : (
                <div className="text-sm text-muted">No points yet — the first sale decides the first leader.</div>
              )}
            </section>

            <Link href="/fantasy" className="block rounded-xl border border-brand/40 bg-brand/10 p-4 text-center font-semibold text-brand-soft hover:bg-brand/20">
              Build your JCL Fantasy team →
            </Link>
          </>
        )}
      </div>
    </main>
  )
}

function Mini({ label, value, gold }: { label: string; value: React.ReactNode; gold?: boolean }) {
  return (
    <div className="rounded-lg bg-surface-2 px-2 py-2">
      <div className="text-[10px] uppercase tracking-wider text-muted">{label}</div>
      <div className={`font-display text-2xl ${gold ? 'text-gold' : ''}`}>{value}</div>
    </div>
  )
}

function Countdown({ left, total }: { left: number; total: number }) {
  const r = 26
  const c = 2 * Math.PI * r
  const frac = Math.max(0, Math.min(1, left / total))
  const urgent = left <= 10
  return (
    <div className="relative grid h-16 w-16 shrink-0 place-items-center">
      <svg viewBox="0 0 64 64" className="absolute inset-0 -rotate-90">
        <circle cx="32" cy="32" r={r} stroke="#26344F" strokeWidth="6" fill="none" />
        <circle cx="32" cy="32" r={r} stroke={urgent ? '#EF4444' : '#FBBF24'} strokeWidth="6" fill="none" strokeDasharray={c} strokeDashoffset={c * (1 - frac)} style={{ transition: 'stroke-dashoffset .25s linear' }} />
      </svg>
      <span className={`font-display text-2xl ${urgent ? 'text-red-400' : ''}`}>{left}</span>
    </div>
  )
}
