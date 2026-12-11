'use client'

// Room presentation for the auction: minimal, very large type for the projector.
// Press F for full screen. Updates by itself from the auction page.
import React from 'react'
import { StealMeter } from '@/components/auction/AnalystGraphics'
import { PlayerPhoto, useAuctionFeed, useStage } from '@/components/auction/useAuctionFeed'
import TeamLogo from '@/components/TeamLogo'
import { verdict } from '@/lib/playerProfiles'
import { SPONSOR_GROUPS } from '@/lib/sponsors'

const W = 1920
const H = 1080
const AUCTION_PARTNER = SPONSOR_GROUPS.flatMap((g) => g.sponsors).find((s) => s.detail === 'Auction Partner')

export default function PresentPage() {
  const { state, current, info, age, sold, celebrate, profileOf } = useAuctionFeed()
  const scale = useStage(W, H)
  const teams = Object.entries(state?.summary || {})
  const soldCount = Object.keys(state?.sold || {}).length
  const soldProfile = sold ? profileOf(sold.name) : undefined
  const style = info?.playingStyle || ''

  return (
    <div className="fixed inset-0 overflow-hidden bg-black">
      <div className="absolute left-1/2 top-1/2" style={{ width: W, height: H, transform: `translate(-50%, -50%) scale(${scale})` }}>
        <div className="flex h-full w-full flex-col bg-[radial-gradient(ellipse_at_top,#14233f_0%,#070b14_70%)] text-white">
          {/* Top bar */}
          <div className="flex h-[110px] items-center justify-between border-b-2 border-gold/40 px-12">
            <div className="font-display text-[64px] leading-none tracking-display">
              JCL <span className="text-gold">AUCTION</span> 2026
            </div>
            <div className="flex items-center gap-8">
              <div className="text-right">
                <div className="text-[22px] uppercase tracking-[0.25em] text-white/60">Sold</div>
                <div className="font-display text-[52px] leading-none text-gold">{soldCount}</div>
              </div>
              {AUCTION_PARTNER?.logo && (
                <div className="flex items-center gap-4 rounded-2xl bg-white px-4 py-2">
                  <span className="text-[18px] font-bold uppercase leading-tight tracking-wider text-gray-700">Auction<br />partner</span>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={AUCTION_PARTNER.logo} alt={AUCTION_PARTNER.name} className="h-[70px] w-[70px] object-contain" />
                </div>
              )}
            </div>
          </div>

          {/* Current player */}
          <div className="flex min-h-0 flex-1 items-center gap-16 px-16">
            {current ? (
              <>
                <PlayerPhoto url={info?.photoUrl} name={current} size={560} className="rounded-[40px] border-[10px] border-gold bg-white/5 shadow-2xl" />
                <div className="min-w-0 flex-1">
                  {info?.serialNumber != null && (
                    <div className="font-display text-[90px] leading-none text-gold">#{info.serialNumber}</div>
                  )}
                  <div className="mt-2 font-display text-[150px] leading-[0.95] tracking-display" style={{ overflowWrap: 'anywhere' }}>
                    {current}
                  </div>
                  <div className="mt-10 flex flex-wrap gap-5">
                    {Number.isFinite(age) && <Fact label="Age" value={String(age)} />}
                    {style && <Fact label="Plays as" value={style} />}
                    {Number.isFinite(age) && age >= 35 && <div className="flex items-center rounded-3xl bg-gold px-8 font-display text-[64px] text-ink">35+</div>}
                  </div>
                </div>
              </>
            ) : (
              <div className="w-full text-center">
                <div className="font-display text-[150px] leading-none tracking-display text-white/90">Next player</div>
                <div className="mt-4 text-[48px] text-white/50">coming up…</div>
              </div>
            )}
          </div>

          {/* Last sold */}
          <div className="mx-12 mb-4 flex h-[90px] items-center gap-6 rounded-3xl bg-white/[0.06] px-8">
            <span className="text-[26px] font-bold uppercase tracking-[0.2em] text-white/50">Last sold</span>
            {sold ? (
              <>
                <span className="min-w-0 flex-1 truncate text-[46px] font-bold">{soldProfile?.fullName || sold.name}</span>
                <TeamLogo name={sold.team} size={64} className="rounded-xl" />
                <span className="text-[40px] text-white/80">{sold.team}</span>
                <span className="font-display text-[64px] leading-none text-gold">{sold.points}</span>
              </>
            ) : (
              <span className="text-[40px] text-white/40">No one yet</span>
            )}
          </div>

          {/* Team purses */}
          <div className="grid h-[200px] gap-3 px-12 pb-8" style={{ gridTemplateColumns: `repeat(${Math.max(teams.length, 1)}, minmax(0, 1fr))` }}>
            {teams.map(([name, s]) => (
              <div key={name} className="flex flex-col items-center justify-center rounded-3xl bg-white/[0.06] px-2 text-center">
                <TeamLogo name={name} size={60} className="rounded-xl" />
                <div className="mt-1 w-full truncate text-[22px] font-semibold text-white/80">{name}</div>
                <div className="font-display text-[56px] leading-none text-gold">{s.remaining}</div>
                <div className="text-[18px] text-white/50">{(() => { const n = s.players ?? s.count; return `${n} player${n === 1 ? '' : 's'}` })()}</div>
              </div>
            ))}
          </div>
        </div>

        {/* SOLD */}
        {celebrate && sold && (
          <div className="absolute inset-0 z-50 flex items-center justify-center bg-black/90">
            <div className="text-center text-white">
              <div className="font-display text-[220px] leading-none tracking-display text-gold">SOLD!</div>
              <div className="mt-6 text-[90px] font-bold leading-none">{soldProfile?.fullName || sold.name}</div>
              <div className="mt-8 flex items-center justify-center gap-8 text-[64px] font-semibold">
                <TeamLogo name={sold.team} size={180} className="rounded-3xl" />
                {sold.team}
              </div>
              <div className="mt-6 font-display text-[130px] leading-none text-gold">{sold.points} points</div>
              {soldProfile?.fairPrice != null && (
                <div className="mt-6 flex origin-top scale-150 justify-center">
                  <StealMeter verdict={verdict(sold.points, soldProfile.fairPrice)} price={sold.points} fair={soldProfile.fairPrice} />
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  )
}

function Fact({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-3xl bg-white/[0.08] px-8 py-4">
      <div className="text-[24px] uppercase tracking-[0.2em] text-white/50">{label}</div>
      <div className="font-display text-[72px] leading-none">{value}</div>
    </div>
  )
}
