'use client'

// The crowd's phone screen on auction night: predict who buys each player and for how much.

import { useCallback, useEffect, useState } from 'react'
import Link from 'next/link'
import { Trophy, LogOut, Lock, Gavel } from 'lucide-react'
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
  auction?: { started: boolean; finished: boolean }
}

export default function PlayPage() {
  const { fan, setFan, ready, logout } = useFan()
  const [feed, setFeed] = useState<Feed | null>(null)
  const [tab, setTab] = useState<'play' | 'board'>('play')

  const load = useCallback(async () => {
    try {
      setFeed(await (await fetch('/api/predict', { cache: 'no-store' })).json())
    } catch {}
  }, [])

  useEffect(() => {
    load()
    const id = setInterval(() => !document.hidden && load(), 4000)
    return () => clearInterval(id)
  }, [load, fan])

  const started = !!feed?.auction?.started
  const finished = !!feed?.auction?.finished
  useEffect(() => {
    if (!started && tab === 'board') setTab('play')
  }, [started, tab])

  const tabCls = (on: boolean, enabled: boolean) =>
    `flex items-center justify-center gap-1 rounded-md py-2 text-sm font-semibold ${on ? 'bg-gold text-ink' : enabled ? 'text-muted hover:text-fg' : 'cursor-not-allowed text-muted/50'}`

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
            <p className="text-muted">Predict the price — and the team that buys — for every player. Before the auction, go through all the players. Once it starts, players come up in sets of 10: call the whole set, and change a call until that player goes under the hammer. Predict at least 30 players to make the leaderboard. Top of the leaderboard wins!</p>
            <FanGate onFan={setFan} />
          </>
        ) : (
          <>
            <nav className="grid grid-cols-3 gap-1 rounded-lg bg-surface-2 p-1">
              <button className={tabCls(tab === 'play', true)} onClick={() => setTab('play')}>
                Play
              </button>
              <button className={tabCls(tab === 'board', started)} disabled={!started} onClick={() => setTab('board')} title={started ? undefined : 'Opens when the auction starts'}>
                {!started && <Lock className="h-3.5 w-3.5" />} Leaderboard
              </button>
              {finished ? (
                <Link href="/fantasy" className={tabCls(false, true)}>
                  Fantasy
                </Link>
              ) : (
                <span className={tabCls(false, false)} title="Opens after the auction">
                  <Lock className="h-3.5 w-3.5" /> Fantasy
                </span>
              )}
            </nav>
            {!started && <div className="-mt-3 text-center text-[11px] text-muted">Leaderboard opens when the auction starts · Fantasy after it ends</div>}

            {tab === 'play' ? (
              !started ? (
                <BulkPredictions mode="all" />
              ) : (
                <>
                  {feed?.round && (
                    <div className="flex items-center gap-3 rounded-xl border border-gold/50 bg-gold/10 px-3 py-2">
                      <Gavel className="h-5 w-5 shrink-0 text-gold" />
                      <div className="min-w-0 text-sm">
                        <span className="text-muted">On the block: </span>
                        <b className="text-gold">{feed.round.profile?.fullName || feed.round.player}</b>
                        <span className="text-muted"> — calls locked</span>
                      </div>
                    </div>
                  )}
                  <BulkPredictions mode="set" />
                  {feed?.last && (
                    <section className="card space-y-1">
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
                    </section>
                  )}
                </>
              )
            ) : (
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
            )}
          </>
        )}
      </div>
    </main>
  )
}
