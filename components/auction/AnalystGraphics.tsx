'use client'

// Broadcast graphics for the AI auction analyst: fair-price panel, steal-o-meter, team radar.

import { useEffect, useState } from 'react'
import type { PlayerProfile, PublicProfile, Verdict } from '@/lib/playerProfiles'
import { AXES, TONE } from '@/lib/playerProfiles'
import TeamLogo from '@/components/TeamLogo'
export { TONE }


/**
 * Fetches /api/players/profiles once a minute (and whenever `refreshKey` changes, e.g. right after a
 * sale, since the server only reveals a player's fair price once they're sold).
 */
export function useProfiles(refreshKey?: unknown) {
  const [profiles, setProfiles] = useState<PublicProfile[]>([])
  useEffect(() => {
    let alive = true
    const load = () =>
      fetch('/api/players/profiles', { cache: 'no-store' })
        .then((r) => r.json())
        .then((j) => alive && Array.isArray(j?.data) && setProfiles(j.data))
        .catch(() => {})
    load()
    const id = setInterval(load, 60_000)
    return () => {
      alive = false
      clearInterval(id)
    }
  }, [refreshKey])
  return profiles
}

function Stat({ label, value, accent }: { label: string; value: React.ReactNode; accent?: boolean }) {
  return (
    <div className="rounded-lg bg-ink/50 px-2 py-1.5 text-center">
      <div className="text-[10px] font-semibold uppercase tracking-wider text-muted">{label}</div>
      <div className={`font-display text-2xl leading-tight ${accent ? 'text-gold' : 'text-fg'}`}>{value}</div>
    </div>
  )
}

export function FairPricePanel({ profile }: { profile: PublicProfile | null | undefined }) {
  if (!profile) return null
  const c = profile.career
  const latest = profile.seasons[0]
  const conf = { high: 'High confidence', medium: 'Limited data', low: 'New face — no JCL record' }[profile.confidence]
  const balls = profile.seasons.reduce((a, s) => a + s.balls, 0)
  const sr = balls ? Math.round((100 * c.runs) / balls) : 0
  const overs = profile.seasons.reduce((a, s) => a + s.overs, 0)
  const econ = overs ? (profile.seasons.reduce((a, s) => a + s.economy * s.overs, 0) / overs).toFixed(1) : '-'
  return (
    <div className="mt-3 rounded-xl border-2 border-gold/60 bg-gradient-to-br from-ink/80 to-surface-2/80 p-3 text-left shadow-[0_0_40px_rgba(251,191,36,0.15)]">
      <div className="flex items-center justify-between gap-3">
        <div>
          <div className="text-[11px] font-bold uppercase tracking-[0.25em] text-brand-soft">AI Analyst · Fair price</div>
          {profile.fairPrice == null ? (
            <>
              <div className="font-display text-5xl leading-none text-gold/80">🔒 SEALED</div>
              <div className="text-xs text-muted">Revealed when the hammer falls</div>
            </>
          ) : (
            <>
              <div className="font-display text-6xl leading-none text-gold drop-shadow-[0_0_18px_rgba(251,191,36,0.45)]">{profile.fairPrice}</div>
              <div className="text-xs text-muted">{conf}</div>
            </>
          )}
        </div>
        <div className="text-right text-sm">
          {profile.lastAuction ? (
            <>
              <div className="text-muted">{profile.lastAuction.retained ? 'Retained' : 'Sold'} in {profile.lastAuction.year} for</div>
              <div className="font-display text-3xl text-fg">{profile.lastAuction.price}</div>
              <div className="flex items-center justify-end gap-1.5 text-xs text-muted">
                <TeamLogo name={profile.lastAuction.team} size={22} />
                {profile.lastAuction.team}
              </div>
            </>
          ) : (
            <div className="rounded-full bg-brand/20 px-3 py-1 text-xs font-bold uppercase tracking-wider text-brand-soft">First JCL auction</div>
          )}
        </div>
      </div>
      {!profile.isNew && (
        <div className="mt-3 grid grid-cols-6 gap-1.5">
          <Stat label="Matches" value={c.matches} />
          <Stat label="Runs" value={c.runs} accent />
          <Stat label="SR" value={sr || '-'} />
          <Stat label="Sixes" value={c.sixes} />
          <Stat label="Wkts" value={c.wickets} accent />
          <Stat label="Econ" value={econ} />
        </div>
      )}
      {latest && (
        <div className="mt-2 text-center text-xs text-muted">
          JCL {latest.year}: {latest.runs} runs{latest.highest ? ` (best ${latest.highest})` : ''} · {latest.wickets} wkts · {latest.catches} catches
          {latest.team ? ` · ${latest.team}` : ''}
        </div>
      )}
    </div>
  )
}

/** Semicircle gauge; needle sweeps from fair (centre) to the verdict. */
export function StealMeter({ verdict, price, fair }: { verdict: Verdict; price: number; fair: number }) {
  const [shown, setShown] = useState(0)
  useEffect(() => {
    const t = setTimeout(() => setShown(verdict.needle), 250)
    return () => clearTimeout(t)
  }, [verdict.needle])
  const zones = [
    { from: 180, to: 144, c: TONE.green },
    { from: 144, to: 108, c: TONE.teal },
    { from: 108, to: 72, c: TONE.gold },
    { from: 72, to: 36, c: TONE.orange },
    { from: 36, to: 0, c: TONE.orange },
  ]
  const arc = (a0: number, a1: number, r: number) => {
    const p = (a: number) => [150 + r * Math.cos((a * Math.PI) / 180), 150 - r * Math.sin((a * Math.PI) / 180)]
    const [x0, y0] = p(a0)
    const [x1, y1] = p(a1)
    return `M ${x0} ${y0} A ${r} ${r} 0 0 1 ${x1} ${y1}`
  }
  const diff = price - fair
  return (
    <div className="flex flex-col items-center">
      <svg viewBox="0 0 300 175" className="w-[420px] max-w-full">
        {zones.map((z) => (
          <path key={z.from} d={arc(z.from, z.to, 120)} stroke={z.c} strokeWidth={26} fill="none" opacity={0.9} />
        ))}
        <text x="22" y="172" fill="#A7B4C8" fontSize="12" fontWeight={700}>STEAL</text>
        <text x="236" y="172" fill="#A7B4C8" fontSize="12" fontWeight={700}>PREMIUM</text>
        <g style={{ transform: `rotate(${shown * 90}deg)` /* -90 = steal (left), +90 = premium (right) */, transformOrigin: '150px 150px', transition: 'transform 1.6s cubic-bezier(.2,1.4,.4,1)' }}>
          <line x1="150" y1="150" x2="150" y2="42" stroke="#fff" strokeWidth={6} strokeLinecap="round" />
        </g>
        <circle cx="150" cy="150" r="13" fill="#fff" />
      </svg>
      <div className="-mt-2 font-display text-7xl leading-none tracking-wide" style={{ color: TONE[verdict.tone], textShadow: `0 0 30px ${TONE[verdict.tone]}88` }}>
        {verdict.label}
      </div>
      <div className="mt-1 text-lg text-muted">
        Fair price {fair} · {diff === 0 ? 'bang on' : diff < 0 ? `${-diff} under` : `${diff} over`}
      </div>
    </div>
  )
}

export function Radar({ axes, size = 220, color = '#FBBF24', ghost }: { axes: Record<string, number>; size?: number; color?: string; ghost?: Record<string, number> }) {
  const n = AXES.length
  const c = size / 2
  const r = size / 2 - 42
  const pt = (i: number, v: number) => {
    const a = -Math.PI / 2 + (i * 2 * Math.PI) / n
    return [c + (r * v * Math.cos(a)) / 100, c + (r * v * Math.sin(a)) / 100]
  }
  const poly = (vals: Record<string, number>) => AXES.map((k, i) => pt(i, Math.max(4, vals[k] ?? 0)).join(',')).join(' ')
  return (
    <svg viewBox={`0 0 ${size} ${size}`} width={size} height={size}>
      {[25, 50, 75, 100].map((g) => (
        <polygon key={g} points={AXES.map((_, i) => pt(i, g).join(',')).join(' ')} fill="none" stroke="#26344F" strokeWidth={1} />
      ))}
      {AXES.map((k, i) => {
        const [x, y] = pt(i, 100)
        const [lx, ly] = pt(i, 128)
        return (
          <g key={k}>
            <line x1={c} y1={c} x2={x} y2={y} stroke="#26344F" />
            <text x={lx} y={ly} fill="#A7B4C8" fontSize={10} fontWeight={700} textAnchor="middle" dominantBaseline="middle">
              {k.toUpperCase()}
            </text>
          </g>
        )
      })}
      {ghost && <polygon points={poly(ghost)} fill="none" stroke="#ffffff55" strokeDasharray="3 3" />}
      <polygon points={poly(axes)} fill={`${color}55`} stroke={color} strokeWidth={2.5} style={{ transition: 'all 1s ease' }} />
    </svg>
  )
}
