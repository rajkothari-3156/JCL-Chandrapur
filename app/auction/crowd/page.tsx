'use client'

// OBS / projector scene for the prediction game: QR to join, live call count, crowd vs. reality, leaderboard.

import { useEffect, useState } from 'react'
import QRCode from 'qrcode'
import { Trophy, Users } from 'lucide-react'

type Crowd = { teams: Array<{ team: string; pct: number }>; avgPrice: number | null; rightTeam: number }
type Feed = {
  now: number
  round: null | { player: string; closesAt: number; closed: boolean; count: number; crowd: Crowd | null }
  last: null | { roundId: string; player: string; team: string; price: number; count: number; crowd: Crowd; top: Array<{ name: string; points: number; team: string; price: number }> }
  leaderboard: { top: Array<{ rank: number; name: string; points: number }>; players: number }
}

export default function CrowdScreen() {
  const [qr, setQr] = useState('')
  const [url, setUrl] = useState('')
  const [feed, setFeed] = useState<Feed | null>(null)
  const [skew, setSkew] = useState(0)
  const [now, setNow] = useState(Date.now())

  useEffect(() => {
    const u = `${window.location.origin}/play`
    setUrl(u.replace(/^https?:\/\//, ''))
    QRCode.toDataURL(u, { margin: 1, width: 600, color: { dark: '#0B1220', light: '#FFFFFF' } }).then(setQr)
    const load = () =>
      fetch('/api/predict/crowd', { cache: 'no-store' })
        .then((r) => r.json())
        .then((j: Feed) => {
          setFeed(j)
          setSkew(j.now - Date.now())
        })
        .catch(() => {})
    load()
    const a = setInterval(load, 2000)
    const b = setInterval(() => setNow(Date.now()), 250)
    return () => {
      clearInterval(a)
      clearInterval(b)
    }
  }, [])

  const r = feed?.round
  const left = r ? Math.max(0, Math.ceil((r.closesAt - (now + skew)) / 1000)) : 0
  const last = feed?.last
  const recent = last && Date.now() + skew - new Date((last as any).at || 0).getTime() < 60_000

  return (
    <div className="grid min-h-screen grid-cols-[1fr_1.15fr] gap-8 bg-[radial-gradient(ellipse_at_top_left,#16223A_0%,#0B1220_55%,#05080f_100%)] p-10 text-fg">
      {/* left: join */}
      <div className="flex flex-col items-center justify-center rounded-3xl border border-gold/40 bg-surface/60 p-8 text-center">
        <div className="text-sm font-bold uppercase tracking-[0.4em] text-brand-soft">Play along</div>
        <h1 className="font-display text-7xl leading-none tracking-wide">Call the bid</h1>
        <p className="mt-2 max-w-md text-xl text-muted">Guess the team and the price for every player. Best caller tonight wins!</p>
        {qr && <img src={qr} alt="QR code to join the prediction game" className="mt-6 w-[380px] max-w-full rounded-2xl border-8 border-white shadow-[0_0_60px_rgba(251,191,36,0.35)]" />}
        <div className="mt-4 font-display text-4xl text-gold">{url}</div>
        <div className="mt-2 flex items-center gap-2 text-lg text-muted">
          <Users className="h-5 w-5" /> {feed?.leaderboard.players ?? 0} fans on the board
        </div>
      </div>

      {/* right: live */}
      <div className="flex flex-col gap-6">
        <div className="rounded-3xl border border-line bg-surface/70 p-6">
          {r ? (
            <>
              <div className="text-sm font-bold uppercase tracking-[0.3em] text-muted">Now up</div>
              <div className="font-display text-6xl leading-tight">{r.player}</div>
              {!r.closed ? (
                <div className="mt-2 flex items-end justify-between">
                  <div className="text-2xl">
                    <span className="font-display text-6xl text-gold">{r.count}</span> calls made
                  </div>
                  <div className={`font-display text-7xl ${left <= 10 ? 'animate-pulse text-red-400' : 'text-fg'}`}>{Math.floor(left / 60)}:{String(left % 60).padStart(2, '0')}</div>
                </div>
              ) : (
                <div className="mt-3">
                  <div className="mb-2 text-xl text-muted">
                    Calls closed · {r.count} fans · crowd's price: <b className="text-gold">{r.crowd?.avgPrice ?? '—'}</b>
                  </div>
                  <Bars crowd={r.crowd} />
                </div>
              )}
            </>
          ) : last && recent ? (
            <Reveal last={last} />
          ) : (
            <div className="py-10 text-center font-display text-5xl text-muted">Next player coming up…</div>
          )}
        </div>

        <div className="flex-1 rounded-3xl border border-line bg-surface/70 p-6">
          <div className="mb-3 flex items-center gap-3 font-display text-5xl">
            <Trophy className="h-9 w-9 text-gold" /> Top callers
          </div>
          {feed?.leaderboard.top.length ? (
            <ol className="grid grid-cols-2 gap-x-6 gap-y-1.5 text-2xl">
              {feed.leaderboard.top.map((row) => (
                <li key={row.rank} className={`flex justify-between rounded-lg px-3 py-1.5 ${row.rank === 1 ? 'bg-gold/20 text-gold' : 'bg-white/5'}`}>
                  <span className="truncate">
                    <span className="mr-3 text-muted">{row.rank}</span>
                    {row.name}
                  </span>
                  <b>{row.points}</b>
                </li>
              ))}
            </ol>
          ) : (
            <div className="text-2xl text-muted">Scan the code — the first sale crowns the first leader.</div>
          )}
        </div>
      </div>
    </div>
  )
}

function Bars({ crowd }: { crowd: Crowd | null }) {
  if (!crowd?.teams.length) return <div className="text-xl text-muted">No calls this time.</div>
  return (
    <div className="space-y-2">
      {crowd.teams.slice(0, 5).map((t) => (
        <div key={t.team} className="flex items-center gap-3 text-xl">
          <div className="w-56 truncate">{t.team}</div>
          <div className="h-7 flex-1 overflow-hidden rounded-full bg-white/10">
            <div className="h-full rounded-full bg-gradient-to-r from-brand to-gold transition-all duration-1000" style={{ width: `${t.pct}%` }} />
          </div>
          <div className="w-16 text-right font-display text-3xl">{t.pct}%</div>
        </div>
      ))}
    </div>
  )
}

function Reveal({ last }: { last: NonNullable<Feed['last']> }) {
  const crowdPick = last.crowd.teams[0]
  return (
    <div className="animate-scale-in">
      <div className="text-sm font-bold uppercase tracking-[0.3em] text-muted">Crowd vs reality</div>
      <div className="font-display text-5xl leading-tight">{last.player}</div>
      <div className="mt-3 grid grid-cols-2 gap-4">
        <div className="rounded-2xl bg-white/5 p-4">
          <div className="text-sm uppercase tracking-widest text-muted">The crowd said</div>
          <div className="font-display text-4xl">{crowdPick?.team ?? '—'}</div>
          <div className="text-xl text-muted">
            {crowdPick ? `${crowdPick.pct}% · ` : ''}avg {last.crowd.avgPrice ?? '—'}
          </div>
        </div>
        <div className="rounded-2xl bg-gold/15 p-4">
          <div className="text-sm uppercase tracking-widest text-gold">Sold to</div>
          <div className="font-display text-4xl text-gold">{last.team}</div>
          <div className="text-xl">for {last.price}</div>
        </div>
      </div>
      <div className="mt-3 text-xl text-muted">
        {last.crowd.rightTeam} of {last.count} called the team
        {last.top[0] ? (
          <>
            {' '}· best call: <b className="text-fg">{last.top[0].name}</b> (+{last.top[0].points})
          </>
        ) : null}
      </div>
    </div>
  )
}
