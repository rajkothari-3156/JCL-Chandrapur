'use client'

// Full-screen OBS scene: live team-strength radars that grow with every purchase.

import { useEffect, useMemo, useRef, useState } from 'react'
import { Radar, useProfiles } from '@/components/auction/AnalystGraphics'
import { normName, teamRosters, teamStrengths, TeamStrength } from '@/lib/playerProfiles'

const COLORS = ['#FBBF24', '#14B8A6', '#F472B6', '#60A5FA', '#A78BFA', '#F97316', '#34D399', '#F87171', '#E879F9', '#38BDF8']

export default function RadarPage() {
  const profiles = useProfiles()
  const [state, setState] = useState<any>(null)
  const [lastBuy, setLastBuy] = useState<{ team: string; name: string; points: number } | null>(null)
  const prevRef = useRef<Record<string, TeamStrength['axes']>>({})
  const [ghost, setGhost] = useState<Record<string, TeamStrength['axes']>>({})
  const lastKey = useRef('')

  useEffect(() => {
    let alive = true
    const load = () =>
      fetch('/api/auction/state', { cache: 'no-store' })
        .then((r) => r.json())
        .then((j) => alive && setState(j))
        .catch(() => {})
    load()
    const id = setInterval(load, 3000)
    return () => {
      alive = false
      clearInterval(id)
    }
  }, [])

  const byKey = useMemo(() => new Map(profiles.map((p) => [p.key, p])), [profiles])
  const strengths = useMemo(() => (state && byKey.size ? teamStrengths(teamRosters(state, byKey)) : []), [state, byKey])
  const ranked = useMemo(() => [...strengths].sort((a, b) => b.overall - a.overall), [strengths])

  // remember the shape before the latest purchase so the growth shows as a dashed outline
  useEffect(() => {
    if (!state?.sold || !strengths.length) return
    const latest = Object.entries<any>(state.sold).sort((a, b) => +new Date(b[1].time) - +new Date(a[1].time))[0]
    const key = latest ? `${latest[0]}|${latest[1].time}` : ''
    if (key && key !== lastKey.current) {
      if (lastKey.current) {
        setGhost({ [latest[1].team]: prevRef.current[latest[1].team] })
        setLastBuy({ team: latest[1].team, name: byKey.get(normName(latest[0]))?.fullName || latest[0], points: latest[1].points })
      }
      lastKey.current = key
    }
    prevRef.current = Object.fromEntries(strengths.map((s) => [s.team, s.axes]))
  }, [state, strengths, byKey])

  const teamNames = Object.keys(state?.teams || {})
  const color = (team: string) => COLORS[Math.max(0, teamNames.indexOf(team)) % COLORS.length]

  return (
    <div className="min-h-screen overflow-hidden bg-[radial-gradient(ellipse_at_top,#16223A_0%,#0B1220_60%,#05080f_100%)] p-8 text-fg">
      <div className="mb-6 flex items-end justify-between">
        <div>
          <div className="text-sm font-bold uppercase tracking-[0.4em] text-brand-soft">AI Analyst · Live</div>
          <h1 className="font-display text-7xl leading-none tracking-wide">Team Strength</h1>
        </div>
        {lastBuy && (
          <div key={lastBuy.name} className="animate-scale-in rounded-xl border-2 px-5 py-3 text-right" style={{ borderColor: color(lastBuy.team) }}>
            <div className="text-xs font-bold uppercase tracking-widest text-muted">Just bought</div>
            <div className="font-display text-4xl leading-tight">{lastBuy.name}</div>
            <div className="text-lg" style={{ color: color(lastBuy.team) }}>
              {lastBuy.team} · {lastBuy.points}
            </div>
          </div>
        )}
      </div>

      {!ranked.length ? (
        <div className="mt-40 text-center text-3xl text-muted">Waiting for teams…</div>
      ) : (
        <div className={`grid gap-5 ${ranked.length > 8 ? 'grid-cols-5' : 'grid-cols-4'}`}>
          {ranked.map((s, i) => {
            const hot = lastBuy?.team === s.team
            return (
              <div
                key={s.team}
                className="relative flex flex-col items-center rounded-2xl border bg-surface/70 p-4 transition-all duration-700"
                style={{ borderColor: hot ? color(s.team) : '#26344F', boxShadow: hot ? `0 0 40px ${color(s.team)}66` : undefined }}
              >
                <div className="absolute left-3 top-3 grid h-9 w-9 place-items-center rounded-full bg-ink font-display text-2xl" style={{ color: color(s.team) }}>
                  {i + 1}
                </div>
                <div className="absolute right-4 top-3 text-right">
                  <div className="font-display text-4xl leading-none" style={{ color: color(s.team) }}>
                    {s.overall}
                  </div>
                  <div className="text-[10px] font-bold uppercase tracking-wider text-muted">Rating</div>
                </div>
                <div className="mt-1 max-w-[70%] truncate text-center font-display text-3xl tracking-wide">{s.team}</div>
                <Radar axes={s.axes} color={color(s.team)} ghost={hot ? ghost[s.team] : undefined} size={ranked.length > 8 ? 230 : 260} />
                <div className="text-sm text-muted">{s.players} players</div>
              </div>
            )
          })}
        </div>
      )}
      <div className="mt-6 text-center text-xs text-muted">
        Ratings compare teams with each other (strongest = 100). Built from CricHeroes MVP points, JCL 2023–2025. Value = fair price minus price paid.
      </div>
    </div>
  )
}
