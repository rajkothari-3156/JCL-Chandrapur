'use client'

// The set of players being auctioned now (drawn 10 at a time on the auction desk), for the big screens.
import React from 'react'
import TeamLogo from '@/components/TeamLogo'
import { PlayerPhoto, type SetPlayer } from '@/components/auction/useAuctionFeed'

type SetView = { no: number; players: SetPlayer[]; left: number }

const short = (name: string) => {
  const w = name.trim().split(/\s+/)
  return w.length > 1 ? `${w[0]} ${w[w.length - 1][0]}.` : name
}

/** Big grid for when nobody is on the block: "Set 3 · up next". */
export function SetGrid({ set, scale = 1 }: { set: SetView; scale?: number }) {
  const px = (n: number) => Math.round(n * scale)
  return (
    <div className="w-full">
      <div className="mb-6 flex items-baseline justify-center gap-6">
        <div className="font-display leading-none tracking-display text-gold" style={{ fontSize: px(96) }}>SET {set.no}</div>
        <div className="font-display leading-none tracking-display text-white/85" style={{ fontSize: px(64) }}>
          {set.left === set.players.length ? 'Up next' : `${set.left} to go`}
        </div>
      </div>
      <div className="grid grid-cols-5" style={{ gap: px(18) }}>
        {set.players.map((p) => (
          <div
            key={p.name}
            className={`relative flex flex-col items-center rounded-3xl border-2 text-center ${
              p.status === 'up' ? 'border-gold bg-gold/15' : p.status === 'sold' ? 'border-brand/50 bg-brand/10' : p.status === 'unsold' ? 'border-white/10 bg-white/[0.03] opacity-50' : 'border-white/15 bg-white/[0.06]'
            }`}
            style={{ padding: px(14) }}
          >
            <PlayerPhoto url={p.reg?.photoUrl} name={p.name} size={px(130)} className="rounded-2xl bg-white/5" />
            <div className="mt-2 w-full truncate font-bold leading-tight" style={{ fontSize: px(30) }}>{p.name}</div>
            <div className="text-white/50" style={{ fontSize: px(20) }}>{p.reg?.serialNumber != null ? `#${p.reg.serialNumber}` : ' '}</div>
            {p.status === 'sold' && p.sale && (
              <div className="mt-1 flex items-center gap-2 font-semibold text-brand-soft" style={{ fontSize: px(22) }}>
                <TeamLogo name={p.sale.team} size={px(30)} className="rounded" /> {p.sale.points}
              </div>
            )}
            {p.status === 'unsold' && <div className="mt-1 font-semibold uppercase tracking-widest text-white/60" style={{ fontSize: px(20) }}>Unsold</div>}
            {p.status === 'up' && <div className="mt-1 font-bold uppercase tracking-widest text-gold" style={{ fontSize: px(20) }}>On the block</div>}
          </div>
        ))}
      </div>
    </div>
  )
}

/** One-line strip of the set, for when a player is on the block. */
export function SetStrip({ set, height, label = 18, name = 22, className = '' }: { set: SetView; height: number; label?: number; name?: number; className?: string }) {
  return (
    <div className={`flex items-center gap-2 ${className}`} style={{ height }}>
      <div className="flex shrink-0 flex-col items-center justify-center rounded-xl bg-gold px-3 text-ink" style={{ height: height - 8 }}>
        <div className="font-bold uppercase leading-none tracking-widest" style={{ fontSize: label * 0.75 }}>Set</div>
        <div className="font-display leading-none" style={{ fontSize: label * 1.8 }}>{set.no}</div>
      </div>
      <div className="grid min-w-0 flex-1 gap-1.5" style={{ gridTemplateColumns: `repeat(${set.players.length}, minmax(0, 1fr))`, height: height - 8 }}>
        {set.players.map((p) => (
          <div
            key={p.name}
            className={`flex min-w-0 flex-col items-center justify-center rounded-lg border px-1 text-center leading-tight ${
              p.status === 'up' ? 'border-gold bg-gold text-ink' : p.status === 'sold' ? 'border-brand/50 bg-brand/15 text-white' : p.status === 'unsold' ? 'border-white/10 bg-black/40 text-white/40 line-through' : 'border-white/20 bg-black/55 text-white'
            }`}
          >
            <div className="w-full truncate font-bold" style={{ fontSize: name }}>{short(p.name)}</div>
            {p.status === 'sold' && p.sale ? (
              <div className="flex items-center gap-1 text-brand-soft" style={{ fontSize: name * 0.75 }}>
                <TeamLogo name={p.sale.team} size={name * 0.9} className="rounded" /> {p.sale.points}
              </div>
            ) : (
              <div className={p.status === 'up' ? 'font-bold uppercase' : 'text-white/50'} style={{ fontSize: name * 0.7 }}>
                {p.status === 'up' ? 'Now' : p.status === 'unsold' ? 'Unsold' : p.reg?.serialNumber != null ? `#${p.reg.serialNumber}` : 'Up next'}
              </div>
            )}
          </div>
        ))}
      </div>
    </div>
  )
}

/** Full-height column of the set (photo + name + result), for the right side of the room screen. */
export function SetColumn({ set, width = 440 }: { set: SetView; width?: number }) {
  return (
    <div className="flex h-full shrink-0 flex-col border-l-2 border-gold/30 bg-white/[0.03] px-4 py-4" style={{ width }}>
      <div className="mb-3 flex items-baseline justify-between px-1">
        <div className="font-display text-[56px] leading-none tracking-display text-gold">SET {set.no}</div>
        <div className="font-display text-[34px] leading-none text-white/70">{set.left} to go</div>
      </div>
      {/* the player on the block gets a much taller row */}
      <div className="grid min-h-0 flex-1 gap-2" style={{ gridTemplateRows: set.players.map((p) => (p.status === 'up' ? 'minmax(0, 2.6fr)' : 'minmax(0, 1fr)')).join(' ') }}>
        {set.players.map((p) => {
          const up = p.status === 'up'
          return (
          <div
            key={p.name}
            className={`flex min-h-0 items-center gap-3 rounded-2xl border-2 px-2 ${up ? 'shadow-[0_0_40px_rgba(251,191,36,0.45)]' : ''} ${
              p.status === 'up' ? 'border-gold bg-gold text-ink' : p.status === 'sold' ? 'border-brand/50 bg-brand/15 text-white' : p.status === 'unsold' ? 'border-white/10 bg-black/30 text-white/40' : 'border-white/15 bg-white/[0.06] text-white'
            }`}
          >
            <PlayerPhoto url={p.reg?.photoUrl} name={p.name} size={up ? 150 : 56} className={`rounded-xl ${up ? 'border-4 border-ink/40 bg-ink' : 'bg-white/5'} ${p.status === 'unsold' ? 'opacity-40' : ''}`} />
            <div className="min-w-0 flex-1 leading-tight">
              <div className={`font-bold ${up ? 'line-clamp-2 font-display text-[52px] leading-[0.95] tracking-display' : 'truncate text-[28px]'} ${p.status === 'unsold' ? 'line-through' : ''}`}>{p.name}</div>
              <div className={`flex items-center gap-1.5 ${up ? 'mt-1 text-[22px]' : 'text-[18px]'} ${p.status === 'up' ? 'font-bold uppercase' : p.status === 'sold' ? 'text-brand-soft' : 'text-white/50'}`}>
                {p.status === 'sold' && p.sale ? (
                  <>
                    <TeamLogo name={p.sale.team} size={24} className="rounded" />
                    <span className="truncate">{p.sale.team}</span>
                    <b className="ml-auto pr-1 font-display text-[30px] leading-none text-gold">{p.sale.points}</b>
                  </>
                ) : p.status === 'up' ? (
                  'On the block now'
                ) : p.status === 'unsold' ? (
                  'Unsold'
                ) : p.reg?.serialNumber != null ? (
                  `#${p.reg.serialNumber}`
                ) : (
                  'Up next'
                )}
              </div>
            </div>
          </div>
          )
        })}
      </div>
    </div>
  )
}
